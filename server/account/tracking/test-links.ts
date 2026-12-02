import { bodyLimit } from 'hono/body-limit'
import type { Hono } from 'hono'
import { randomToken } from '../../core/crypto.ts'
import { jsonNotFound, type StoreEnv } from '../../core/http.ts'
import type { StoreCtx } from '../../core/store.ts'
import { serializeCampaign, type CampaignRow } from '../campaigns/model.ts'
import { getNewsletterRow } from '../newsletters/index.ts'
import { parseTheme, renderWeb } from '../render/index.ts'
import { themedPage, unsubscribeIntent } from './pages.ts'
import { publicUrl, signToken, verifyToken } from './tokens.ts'

export const TEST_EMAIL_PATH = '/test-email/'
const TTL = 24 * 60 * 60 * 1000
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
}

export async function testEmailLinks(ctx: StoreCtx, campaign: CampaignRow) {
  const expires = ctx.now() + TTL
  const nonce = randomToken(12)
  const link = async (page: string) => publicUrl(ctx, TEST_EMAIL_PATH + await signToken(ctx, 'test', [campaign.id, campaign.revision, expires, nonce, page]))
  const [unsubscribe, preferences, web] = await Promise.all([link('unsubscribe'), link('preferences'), link('web')])
  return { unsubscribe, preferences, web }
}

export function mountTestEmailRoutes(app: Hono<StoreEnv>) {
  const path = TEST_EMAIL_PATH + ':token'
  app.use(path, async (c, next) => {
    await next()
    for (const [name, value] of Object.entries(headers)) c.header(name, value)
  })
  app.post(path, bodyLimit({ maxSize: 4096 }))
  app.on(['GET', 'POST'], path, async (c) => {
    const ctx = c.get('ctx')
    const token = c.req.param('token')
    if (!token) return jsonNotFound(c)
    const parts = await verifyToken(ctx, token, 'test')
    if (parts?.length !== 5) return jsonNotFound(c)
    const [id, revision, expires, , page] = parts
    if (!id || !revision || !expires || !Number.isSafeInteger(Number(expires)) || Number(expires) <= ctx.now()) return jsonNotFound(c)
    const row = ctx.db.get<CampaignRow>('SELECT * FROM campaigns WHERE id = ? AND revision = ?', id, Number(revision))
    const newsletter = row && getNewsletterRow(ctx, row.newsletter_id)
    if (!row || !newsletter || newsletter.archived_at !== null) return jsonNotFound(c)

    if (page === 'web') {
      if (c.req.method !== 'GET') return jsonNotFound(c)
      return c.html(renderWeb({ campaign: serializeCampaign(row), newsletter, theme: parseTheme(newsletter.theme) }).html)
    }
    if (page !== 'unsubscribe' && page !== 'preferences') return jsonNotFound(c)
    const lines = ['This is a test email. No subscription or preferences will change.']
    if (c.req.method === 'POST') {
      const intent = await unsubscribeIntent(c.req.raw)
      if (intent === 'one-click' && page === 'unsubscribe') return c.text('Test unsubscribe complete. No subscription was changed.')
      if (intent !== 'confirm') return c.text('Invalid unsubscribe request.', 400)
      return c.html(themedPage({ newsletter, title: 'Test unsubscribe complete', lines }))
    }
    return c.html(themedPage({ newsletter, title: page === 'unsubscribe' ? 'Test: Unsubscribe?' : 'Test: Your preferences', lines, form: { action: TEST_EMAIL_PATH + token, button: 'Try unsubscribe' } }))
  })
}
