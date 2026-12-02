import type { Hono } from 'hono'
import { randomToken, sha256, toBase64 } from '../../core/crypto.ts'
import type { StoreEnv } from '../../core/http.ts'
import type { StoreCtx } from '../../core/store.ts'
import { serializeCampaign, type CampaignRow } from '../campaigns/model.ts'
import { getNewsletterRow } from '../newsletters/index.ts'
import { parseTheme, renderWeb } from '../render/index.ts'
import { publicUrl, signToken, verifyToken } from './tokens.ts'

export const TEST_EMAIL_PATH = '/test-email/'
export const TEST_EMAIL_EXCHANGE = TEST_EMAIL_PATH + 'exchange'
export const TEST_EMAIL_TYPE = 'application/octet-stream'
const MAX_TOKEN_BYTES = 1024
const TTL = 24 * 60 * 60 * 1000
const VERSION = 'fragment-v1'
const CSP = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
const unavailable = 'This test link is missing, invalid, or expired. Open the original test email in a browser with JavaScript enabled, or request a new test.'

const bootstrap = `async function openTestLink() {
  if (!location.hash) return;
  const main = document.querySelector('main');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.textContent = ${JSON.stringify(unavailable)};
  main.replaceChildren(status);
  try {
    const token = location.hash.slice(1);
    history.replaceState(null, '', '${TEST_EMAIL_PATH}');
    if (!token || token.length > ${MAX_TOKEN_BYTES}) return;
    const response = await fetch('${TEST_EMAIL_EXCHANGE}', {
      method: 'POST',
      mode: 'same-origin',
      credentials: 'omit',
      redirect: 'manual',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': '${TEST_EMAIL_TYPE}' },
      body: token,
    });
    if (!response.ok) return;
    const template = document.createElement('template');
    template.innerHTML = await response.text();
    if (!status.isConnected) return;
    for (const el of template.content.querySelectorAll('img')) el.removeAttribute('src');
    for (const el of template.content.querySelectorAll('a')) el.removeAttribute('href');
    for (const el of template.content.querySelectorAll('meta, title')) el.remove();
    const demo = template.content.querySelector('#unsubscribe-demo');
    if (demo) demo.addEventListener('click', () => {
      main.querySelector('h1').textContent = 'Test unsubscribe complete';
      demo.remove();
    });
    main.replaceChildren(template.content);
  } catch {
    status.textContent = 'This test link could not be opened. Reopen the original test email or request a new test.';
  }
}
addEventListener('hashchange', openTestLink);
openTestLink();`

export function testEmailResponse(body: BodyInit | null, status = 200, scriptHash?: string, allow?: string): Response {
  return new Response(body, { status, headers: {
    'Content-Type': status === 200 ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    'X-DNS-Prefetch-Control': 'off',
    'Content-Security-Policy': CSP + (scriptHash ? `; script-src 'sha256-${scriptHash}'; connect-src 'self'` : ''),
    ...(allow ? { Allow: allow } : {}),
  } })
}

export const testEmailError = (status: number, allow?: string) => testEmailResponse('Test link unavailable.', status, undefined, allow)

export async function testEmailLanding(method: string) {
  if (method !== 'GET' && method !== 'HEAD') return testEmailError(405, 'GET, HEAD')
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Test email link</title></head><body><main><p role="status">${unavailable}</p></main><script>${bootstrap}</script></body></html>`
  return testEmailResponse(method === 'HEAD' ? null : body, 200, toBase64(await sha256(bootstrap)))
}

export async function readTestEmailToken(request: Request) {
  if (request.headers.get('Content-Type') !== TEST_EMAIL_TYPE || request.headers.has('Content-Encoding')) return testEmailError(415)
  const length = request.headers.get('Content-Length')
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_TOKEN_BYTES)) return testEmailError(413)
  if (!request.body) return testEmailError(400)
  const buffer = new Uint8Array(MAX_TOKEN_BYTES)
  const reader = request.body.getReader()
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (size + value.byteLength > MAX_TOKEN_BYTES) {
        void reader.cancel().catch(() => {})
        return testEmailError(413)
      }
      buffer.set(value, size)
      size += value.byteLength
    }
    const token = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer.subarray(0, size))
    const match = /^(acc_[a-z2-7]{16})\.test\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{22}$/.exec(token)
    if (!match || match[0] !== token) return testEmailError(404)
    return { token, accountId: match[1] }
  } catch {
    return testEmailError(400)
  } finally {
    reader.releaseLock()
  }
}

export async function testEmailLinks(ctx: StoreCtx, campaign: CampaignRow) {
  const expires = ctx.now() + TTL
  const nonce = randomToken(12)
  const link = async (page: string) => publicUrl(ctx, TEST_EMAIL_PATH + '#' + await signToken(ctx, 'test', [VERSION, campaign.id, campaign.revision, expires, nonce, page]))
  const [unsubscribe, preferences, web] = await Promise.all([link('unsubscribe'), link('preferences'), link('web')])
  return { unsubscribe, preferences, web }
}

export function mountTestEmailRoutes(app: Hono<StoreEnv>) {
  app.post(TEST_EMAIL_EXCHANGE, async (c) => {
    try {
      const ctx = c.get('ctx')
      const input = await readTestEmailToken(c.req.raw)
      if (input instanceof Response) return input
      const parts = await verifyToken(ctx, input.token, 'test')
      if (parts?.length !== 6) return testEmailError(404)
      const [version, id, revision, expires, nonce, page] = parts
      const expiry = Number(expires)
      const now = ctx.now()
      if (version !== VERSION || !id || !/^\d+$/.test(revision) || !/^[A-Za-z0-9_-]{16}$/.test(nonce) ||
        !Number.isSafeInteger(expiry) || expiry <= now || expiry > now + TTL ||
        (page !== 'web' && page !== 'preferences' && page !== 'unsubscribe')) return testEmailError(404)
      const row = ctx.db.get<CampaignRow>('SELECT * FROM campaigns WHERE id = ? AND revision = ?', id, Number(revision))
      const newsletter = row && getNewsletterRow(ctx, row.newsletter_id)
      if (!row || !newsletter || newsletter.archived_at !== null) return testEmailError(404)
      if (page === 'web') return testEmailResponse(renderWeb({ campaign: serializeCampaign(row), newsletter, theme: parseTheme(newsletter.theme) }).html)
      const title = page === 'unsubscribe' ? 'Test: Unsubscribe?' : 'Test: Your preferences'
      return testEmailResponse(`<h1>${title}</h1><p>This is a test email. No subscription or preferences will change.</p><button id="unsubscribe-demo" type="button">Try unsubscribe</button>`)
    } catch {
      return testEmailError(500)
    }
  })
}
