import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sendHooks } from '../account/sending/index.ts'
import { signToken } from '../account/tracking/tokens.ts'
import { sesProvider } from '../email/ses.ts'
import { addContacts, createIssue, sendableInstall } from './sending-setup.ts'

const form = (body: string) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body })
const scanner = { headers: { 'user-agent': 'Example link scanner' } }
const tokenPath = '/test-email/'
const mimeLinks = (raw: string) => {
  const encoded = raw.match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)(?=--mc_)/)![1]
  const html = Buffer.from(encoded, 'base64').toString()
  return { html, links: [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]) }
}

test('test MIME links open a private draft preview and simulate unsubscribe without subscriber writes', async (t) => {
  const { install, owner, nl, ctx } = await sendableInstall()
  t.after(() => { sendHooks.provider = null; install.close() })
  await install.runJobs()
  addContacts(ctx, nl.id, 1)
  const draft = await createIssue(owner, nl.id, {
    format: 'html',
    html: '<p>Private fixture draft</p><img src="/img/fixture/logo.png"><img src="/confirm/fixture"><a href="https://example.org/">Direct</a><a href="{{unsubscribe_url}}">Opt out</a><a href="{{preferences_url}}">Options</a><a href="{{web_url}}">Read online</a>',
  })

  let raw = ''
  sendHooks.provider = () => sesProvider({
    ...ctx,
    platform: { ...ctx.platform, fetch: async (input, init) => {
      const payload = await new Request(input, init).json()
      raw = Buffer.from(payload.Content.Raw.Data, 'base64').toString()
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
  assert.ok(footer.every((url) => url.startsWith('http://app.example.com' + tokenPath)))
  assert.ok(unfolded.includes('List-Unsubscribe: <' + unsubscribe + '>'))
  assert.match(unfolded, /List-Unsubscribe-Post: List-Unsubscribe=One-Click/)
  assert.doesNotMatch(unfolded, /mailto:|X-MC-Delivery/)
  assert.doesNotMatch(html, /\/t\/[co]\//)

  const before = install.writes()
  const [unsubPage, prefsPage, webPage] = await Promise.all(footer.map((url) => install.fetch(url, scanner)))
  for (const response of [unsubPage, prefsPage, webPage]) {
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  }
  const confirmation = await unsubPage.text()
  assert.match(confirmation, /Unsubscribe\?|No subscription or preferences will change/)
  assert.match(confirmation, /name="confirm" value="1"/)
  assert.match(await prefsPage.text(), /Your preferences/)
  const preview = await webPage.text()
  assert.match(preview, /Private fixture draft/)
  assert.ok(preview.includes('src="/img/fixture/logo.png"') && preview.includes('src="/confirm/fixture"'))
  assert.deepEqual(webPage.headers.get('content-security-policy')?.split(';').map((part) => part.trim()).filter((part) => part.startsWith('img-src ')), ["img-src 'none'"])
  assert.equal((await install.fetch(unsubscribe, form('List-Unsubscribe=One-Click'))).status, 200)
  const demoDone = await install.fetch(unsubscribe, form('confirm=1'))
  assert.equal(demoDone.status, 200)
  assert.match(await demoDone.text(), /Test unsubscribe complete/)
  assert.equal((await install.fetch(preferences, form('confirm=1'))).status, 200)
  assert.equal((await install.fetch(preferences, form('List-Unsubscribe=One-Click'))).status, 400)
  assert.equal((await install.fetch(web, form('confirm=1'))).status, 404)
  assert.equal((await install.fetch(unsubscribe, { method: 'POST' })).status, 400)
  assert.equal((await install.fetch(unsubscribe.replace(tokenPath, '/u/'), form('List-Unsubscribe=One-Click'))).status, 404)
  assert.equal(install.writes(), before)
  assert.equal(ctx.db.get<{ status: string }>('SELECT status FROM contacts WHERE newsletter_id = ?', nl.id)!.status, 'subscribed')

  assert.equal((await install.fetch('/n/' + nl.slug + '/' + draft.id)).status, 404)
  assert.doesNotMatch(await (await install.fetch('/n/' + nl.slug)).text(), /Private fixture draft|test-email/)
  const fakeToken = web.replace(/\.[^.]+$/, '.invalid')
  assert.equal((await install.fetch(fakeToken)).status, 404)
  const past = await signToken(ctx, 'test', [draft.id, draft.revision, ctx.now() - 1, 'fixture', 'web'])
  assert.equal((await install.fetch(tokenPath + past)).status, 404)

  await owner.action('campaigns.update', { campaignId: draft.id, revision: draft.revision, html: '<p>New private revision</p>' })
  assert.equal((await install.fetch(web)).status, 404)
  assert.equal((await install.fetch(unsubscribe, form('confirm=1'))).status, 404)
  const changed = await owner.action('campaigns.get', { campaignId: draft.id })
  await owner.action('campaigns.sendTest', { campaignId: changed.id, to })
  const freshWeb = mimeLinks(raw).links.at(-1)!
  install.clock.advance(24 * 60 * 60 * 1000)
  assert.equal((await install.fetch(freshWeb)).status, 404)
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
