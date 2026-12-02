import assert from 'node:assert/strict'
import { test } from 'node:test'
import { serve } from '@hono/node-server'
import { chromium } from 'playwright'
import { sendHooks } from '../account/sending/index.ts'
import { TEST_EMAIL_EXCHANGE, TEST_EMAIL_PATH, TEST_EMAIL_TYPE } from '../account/tracking/test-links.ts'
import { signToken } from '../account/tracking/tokens.ts'
import { createEdge } from '../edge/index.ts'
import { sesProvider } from '../email/ses.ts'
import { APP_URL } from './harness.ts'
import { addContacts, createIssue, sendableInstall } from './sending-setup.ts'

const form = (body: string) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body })
const scanner = { headers: { 'user-agent': 'Example link scanner' } }
const exchange = (body: string, origin = APP_URL): RequestInit => ({ method: 'POST', headers: { 'Content-Type': TEST_EMAIL_TYPE, Origin: origin }, body })
const fragment = (link: string) => new URL(link).hash.slice(1)
const mimeLinks = (raw: string) => {
  const encoded = raw.match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)(?=--mc_)/)![1]
  const html = Buffer.from(encoded, 'base64').toString()
  return { html, links: [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]) }
}

test('test MIME carries fragment-only links with no subscriber authority or one-click headers', async (t) => {
  const { install, owner, nl, ctx } = await sendableInstall()
  t.after(() => { sendHooks.provider = null; install.close() })
  await install.runJobs()
  addContacts(ctx, nl.id, 1)
  const draft = await createIssue(owner, nl.id, {
    format: 'html',
    html: '<p>Private fixture draft</p><img src="/img/fixture/logo.png"><img src="/confirm/fixture"><a href="https://example.org/">Direct</a><a href="{{unsubscribe_url}}">Opt out</a><a href="{{preferences_url}}">Options</a><a href="{{web_url}}">Read online</a>',
  })

  let raw = '', rejectMessage = false
  sendHooks.provider = () => sesProvider({
    ...ctx,
    platform: { ...ctx.platform, fetch: async (input, init) => {
      const payload = await new Request(input, init).json()
      raw = Buffer.from(payload.Content.Raw.Data, 'base64').toString()
      if (rejectMessage) return new Response('Refused: ' + mimeLinks(raw).links.at(-1), { status: 400 })
      return Response.json({ MessageId: 'fixture' })
    } },
  }, { ses_access_key_id: 'fixture', ses_secret_access_key: 'fixture' })
  const to = ['reader0@example.com']
  assert.deepEqual(await owner.action('campaigns.sendTest', { campaignId: draft.id, to }), { sent: to, failed: [] })
  const [head] = raw.split('\r\n\r\n')
  const unfolded = head.replace(/\r\n[ \t]/g, ' ')
  const { html, links: [direct, unsubscribe, preferences, web, ...footer] } = mimeLinks(raw)
  assert.equal(direct, 'https://example.org/')
  assert.deepEqual(footer, [unsubscribe, preferences, web])
  assert.equal(new Set(footer).size, 3)
  assert.ok(footer.every((url) => url.startsWith(APP_URL + TEST_EMAIL_PATH + '#') && !!fragment(url)))
  assert.doesNotMatch(unfolded, /List-Unsubscribe|mailto:|X-MC-Delivery/)
  assert.doesNotMatch(html, /\/t\/[co]\//)

  const before = install.writes()
  const open = (link: string) => install.fetch(TEST_EMAIL_EXCHANGE, exchange(fragment(link)))
  const landing = await install.fetch(TEST_EMAIL_PATH, scanner)
  const bootstrap = await landing.text()
  assert.match(bootstrap, /original test email in a browser with JavaScript enabled/)
  assert.doesNotMatch(bootstrap, /Private fixture draft/)
  const [unsubPage, prefsPage, webPage] = await Promise.all(footer.map(open))
  for (const response of [landing, unsubPage, prefsPage, webPage]) {
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  }
  const confirmation = await unsubPage.text()
  assert.match(confirmation, /Unsubscribe\?/)
  assert.match(confirmation, /No subscription or preferences will change/)
  assert.doesNotMatch(confirmation, /<form|action=/)
  assert.match(await prefsPage.text(), /Your preferences/)
  const preview = await webPage.text()
  assert.match(preview, /Private fixture draft/)
  assert.match(webPage.headers.get('content-security-policy') ?? '', /default-src 'none';.*form-action 'none'/)
  assert.ok(footer.every((link) => ![bootstrap, confirmation, preview].some((page) => page.includes(fragment(link)))))
  assert.equal((await install.fetch(TEST_EMAIL_EXCHANGE, { ...form('List-Unsubscribe=One-Click'), headers: { ...form('').headers, Origin: APP_URL } })).status, 415)
  const subscriberLink = await signToken(ctx, 'u', ['fixture-contact', draft.id])
  assert.equal((await install.fetch(TEST_EMAIL_EXCHANGE, exchange(subscriberLink))).status, 404)
  assert.equal(await signToken(ctx, 'test', ['probe']).then(async (probe) => (await install.fetch('/u/' + probe, form('List-Unsubscribe=One-Click'))).status), 404)
  assert.equal(install.writes(), before)
  assert.equal(ctx.db.get<{ status: string }>('SELECT status FROM contacts WHERE newsletter_id = ?', nl.id)!.status, 'subscribed')

  assert.equal((await install.fetch('/n/' + nl.slug + '/' + draft.id)).status, 404)
  assert.doesNotMatch(await (await install.fetch('/n/' + nl.slug)).text(), /Private fixture draft|test-email/)
  const webToken = fragment(web)
  const tampered = webToken.slice(0, -22) + (webToken.at(-22) === 'A' ? 'B' : 'A') + webToken.slice(-21)
  assert.equal((await install.fetch(TEST_EMAIL_EXCHANGE, exchange(tampered))).status, 404)
  const claims = ['fragment-v1', draft.id, draft.revision, ctx.now() + 60_000, 'synthetic_nonce1', 'web']
  for (const parts of [claims.slice(1), [...claims.slice(0, -1), 'archive'], [...claims.slice(0, 3), ctx.now() - 1, ...claims.slice(4)], [...claims.slice(0, 3), ctx.now() + 48 * 60 * 60 * 1000, ...claims.slice(4)]]) {
    assert.equal((await install.fetch(TEST_EMAIL_EXCHANGE, exchange(await signToken(ctx, 'test', parts)))).status, 404)
  }

  await owner.action('campaigns.update', { campaignId: draft.id, revision: draft.revision, html: '<p>New private revision</p>' })
  assert.equal((await open(web)).status, 404)
  assert.equal((await open(unsubscribe)).status, 404)
  const changed = await owner.action('campaigns.get', { campaignId: draft.id })
  await owner.action('campaigns.sendTest', { campaignId: changed.id, to })
  const freshWeb = mimeLinks(raw).links.at(-1)!
  install.clock.advance(24 * 60 * 60 * 1000)
  assert.equal((await open(freshWeb)).status, 404)

  rejectMessage = true
  const diagnostics = t.mock.method(console, 'error', () => {})
  const rejected = await owner.action('campaigns.sendTest', { campaignId: changed.id, to })
  assert.equal(rejected.failed.length, 1)
  const rejectedLink = fragment(mimeLinks(raw).links.at(-1)!)
  assert.ok(!JSON.stringify([rejected, diagnostics.mock.calls.map((call) => call.arguments)]).includes(rejectedLink))
  assert.deepEqual(diagnostics.mock.calls.map((call) => call.arguments), [['email provider failed {"provider":"ses","stage":"status","status":400}']])
})

test('exchange rejects unsafe transport and forwards only the bounded body to the right account', async (t) => {
  const { install, owner, nl, ctx, accountId } = await sendableInstall()
  t.after(() => install.close())
  const issue = await createIssue(owner, nl.id)
  const token = await signToken(ctx, 'test', ['fragment-v1', issue.id, issue.revision, ctx.now() + 60_000, 'synthetic_nonce1', 'web'])
  let forwarded = 0
  let fault: 'throw' | 'redirect' | null = null
  const edge = createEdge({
    config: install.config,
    keys: async () => install.app.keys,
    stores: install.app.stores,
    blobs: null,
    now: install.clock.now,
    assets: async () => { throw new Error('Test route must not reach assets') },
    async storeFetch(ref, request) {
      forwarded++
      assert.deepEqual(ref, { kind: 'account', accountId })
      assert.ok(request.url === 'https://account.invalid' + TEST_EMAIL_EXCHANGE)
      assert.equal(request.method, 'POST')
      assert.deepEqual([...request.headers], [['content-type', TEST_EMAIL_TYPE], ['x-mc-account', accountId]])
      assert.ok(await request.clone().text() === token)
      if (fault === 'throw') throw new Error(token)
      if (fault === 'redirect') return new Response(token, { status: 302, headers: { Location: '/fixture/' + token } })
      return install.app.account(accountId).fetch(request)
    },
  })
  const fetchEdge = (path: string, init?: RequestInit) => edge.fetch(new Request(APP_URL + path, init))
  const post = exchange(token)
  const stream = new ReadableStream({ start(controller) {
    controller.enqueue(new Uint8Array(1024))
    controller.enqueue(new Uint8Array(1))
    controller.close()
  } })
  const cases: [string, (RequestInit & { duplex?: 'half' }) | undefined, number][] = [
    [TEST_EMAIL_EXCHANGE, undefined, 405],
    [TEST_EMAIL_EXCHANGE, { method: 'OPTIONS' }, 405],
    [TEST_EMAIL_PATH, post, 405],
    [TEST_EMAIL_PATH + 'old-link-marker', undefined, 404],
    [TEST_EMAIL_PATH + '?fixture=marker', undefined, 404],
    [TEST_EMAIL_EXCHANGE + '?fixture=marker', post, 404],
    [TEST_EMAIL_EXCHANGE, exchange(token, 'https://other.example'), 403],
    [TEST_EMAIL_EXCHANGE, { ...post, headers: { 'Content-Type': TEST_EMAIL_TYPE } }, 403],
    [TEST_EMAIL_EXCHANGE, { ...post, headers: { ...post.headers, 'Sec-Fetch-Site': 'cross-site' } }, 403],
    [TEST_EMAIL_EXCHANGE, { ...post, headers: { ...post.headers, 'Content-Type': 'text/plain' } }, 415],
    [TEST_EMAIL_EXCHANGE, { ...post, headers: { ...post.headers, 'Content-Encoding': 'gzip' } }, 415],
    [TEST_EMAIL_EXCHANGE, { ...post, headers: { ...post.headers, 'Content-Length': '1025' } }, 413],
    [TEST_EMAIL_EXCHANGE, { ...post, body: stream, duplex: 'half' }, 413],
    [TEST_EMAIL_EXCHANGE, { ...post, body: null }, 400],
    [TEST_EMAIL_EXCHANGE, exchange(token + '\n'), 404],
    [TEST_EMAIL_EXCHANGE, exchange(token + '&extra=1'), 404],
  ]
  for (const [path, init, status] of cases) {
    const response = await fetchEdge(path, init)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(await response.text(), 'Test link unavailable.')
  }
  assert.equal(forwarded, 0)
  const response = await fetchEdge(TEST_EMAIL_EXCHANGE, { ...post, headers: { ...post.headers, Authorization: 'fixture', Cookie: 'fixture', Referer: APP_URL, 'x-mc-account': 'fixture' } })
  assert.equal(response.status, 200)
  assert.equal(forwarded, 1)
  const diagnostics = t.mock.method(console, 'error', () => {})
  for (fault of ['throw', 'redirect'] as const) {
    const failure = await fetchEdge(TEST_EMAIL_EXCHANGE, post)
    assert.equal(failure.status, 500)
    assert.equal(failure.headers.get('location'), null)
    assert.equal(await failure.text(), 'Test link unavailable.')
  }
  assert.equal(forwarded, 3)
  assert.equal(diagnostics.mock.callCount(), 0)
})

test('browser keeps the capability out of request targets, history, and resources', { skip: process.env.TEST_EMAIL_BROWSER !== '1' }, async (t) => {
  const requests: { method: string; target: string; headers: Headers; body: string }[] = []
  const server = serve({ hostname: '127.0.0.1', port: 0, fetch: async (request) => {
    const { pathname, search, hash } = new URL(request.url)
    if (pathname === '/before') return new Response('Before')
    requests.push({ method: request.method, target: pathname + search + hash, headers: request.headers, body: request.method === 'POST' ? await request.clone().text() : '' })
    return handle(request)
  } })
  t.after(() => { server.close() })
  if (!server.listening) await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject) })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const origin = `http://127.0.0.1:${address.port}`
  const { install, owner, nl, ctx } = await sendableInstall({ env: { APP_URL: origin, APP_HOSTS: APP_URL } })
  t.after(() => install.close())
  const handle = install.app.edge.fetch
  const [reader] = addContacts(ctx, nl.id, 1)
  await install.runJobs()
  const draft = await createIssue(owner, nl.id, { format: 'html', html: '<p>Private browser fixture</p><img src="https://egress.invalid/image"><img src="/confirm/fixture"><a href="https://egress.invalid/page">External link</a><script>throw Error("unsafe")</script>' })
  const to = ['reader0@example.com']
  await owner.action('campaigns.sendTest', { campaignId: draft.id, to })
  const emitted = install.outbox(owner.accountId!).find((message) => message.subject.startsWith('[Test]'))!
  const [unsub, preferences, web] = [...emitted.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).slice(-3)
  assert.ok([unsub, preferences, web].every((link) => new URL(link).origin === origin && fragment(link)))

  const browser = await chromium.launch({ args: ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1', '--proxy-bypass-list=127.0.0.1'] })
  t.after(() => browser.close())
  let blocked = 0
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const disabled = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: 'block' })
  for (const c of [context, disabled]) await c.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    blocked++
    return route.abort()
  })
  await context.addCookies([{ name: 'fixture', value: 'cookie', url: origin }])
  const page = await context.newPage()
  const inactive = await disabled.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => errors.push(message.text()))
  const before = install.writes()
  await page.goto(origin + '/before')
  await page.goto(web)
  await page.getByText('Private browser fixture').waitFor()
  assert.equal(page.url(), origin + TEST_EMAIL_PATH)
  assert.equal(await page.locator('img[src], a[href], form').count(), 0)
  assert.ok(!await page.content().then((html) => html.includes(fragment(web))))
  await page.goBack()
  assert.equal(page.url(), origin + '/before')
  await page.goForward()
  assert.equal(page.url(), origin + TEST_EMAIL_PATH)
  assert.equal(requests.filter(({ method }) => method === 'POST').length, 1)
  await page.goto(preferences)
  await page.getByRole('heading', { name: 'Test: Your preferences' }).waitFor()
  await page.goto(unsub)
  await page.getByRole('heading', { name: 'Test: Unsubscribe?' }).waitFor()
  await page.getByRole('button', { name: 'Try unsubscribe' }).click()
  await page.getByRole('heading', { name: 'Test unsubscribe complete' }).waitFor()
  const invalid = page.waitForResponse((response) => response.url() === origin + TEST_EMAIL_EXCHANGE && response.status() === 404)
  await page.goto(origin + TEST_EMAIL_PATH + '#invalid')
  await invalid
  assert.equal(page.url(), origin + TEST_EMAIL_PATH)
  await page.getByText(/test link is missing, invalid, or expired/).waitFor()
  await page.goto(origin + TEST_EMAIL_PATH)
  await page.getByText(/original test email in a browser with JavaScript enabled/).waitFor()
  await inactive.goto(web)
  await inactive.getByText(/original test email in a browser with JavaScript enabled/).waitFor()
  assert.equal(await inactive.getByText('Private browser fixture').count(), 0)
  const post = requests.filter(({ method }) => method === 'POST')
  assert.equal(post.length, 4)
  assert.ok(post.every(({ target, headers }, index) => target === TEST_EMAIL_EXCHANGE && headers.get('origin') === origin &&
    !headers.has('cookie') && !headers.has('authorization') && !headers.has('referer') &&
    post[index].body === (index === 3 ? 'invalid' : fragment([web, preferences, unsub][index]))))
  assert.ok(requests.every(({ method, target }) => method === 'POST' ? target === TEST_EMAIL_EXCHANGE : target === TEST_EMAIL_PATH))
  assert.equal(blocked, 0)
  assert.equal(install.writes(), before)
  assert.equal(ctx.db.get<{ status: string }>('SELECT status FROM contacts WHERE id = ?', reader)!.status, 'subscribed')
  assert.ok([unsub, preferences, web].every((link) => !errors.some((error) => error.includes(fragment(link)))))
})

test('legacy unsubscribe confirms explicitly and still accepts a direct RFC 8058 POST', async (t) => {
  const { install, owner, nl, ctx } = await sendableInstall()
  t.after(() => install.close())
  const [human, machine] = addContacts(ctx, nl.id, 2)
  const campaign = await createIssue(owner, nl.id)
  const path = '/u/' + await signToken(ctx, 'u', [human, campaign.id])
  const preferences = '/u/' + await signToken(ctx, 'p', [human])
  const status = (id: string) => ctx.db.get<{ status: string }>('SELECT status FROM contacts WHERE id = ?', id)!.status
  const get = await install.fetch(path, scanner)
  assert.equal(get.status, 200)
  assert.match(await get.text(), /name="confirm" value="1"/)
  for (const invalid of [{ method: 'POST' }, form('confirm=0'), form('confirm=1&List-Unsubscribe=One-Click'), form('confirm=1&confirm=1')]) {
    assert.equal((await install.fetch(path, invalid)).status, 400)
  }
  assert.equal((await install.fetch(preferences, form('List-Unsubscribe=One-Click'))).status, 400)
  assert.equal(status(human), 'subscribed')
  const done = await install.fetch(path, form('confirm=1'))
  assert.equal(done.status, 200)
  assert.match(await done.text(), /You are unsubscribed/)
  assert.equal(status(human), 'unsubscribed')
  const body = new FormData()
  body.append('List-Unsubscribe', 'One-Click')
  const oneClick = await install.fetch('/u/' + await signToken(ctx, 'u', [machine, campaign.id]), { method: 'POST', body })
  assert.equal(oneClick.status, 200)
  assert.equal(await oneClick.text(), 'Unsubscribed.')
  assert.equal(status(machine), 'unsubscribed')
})
