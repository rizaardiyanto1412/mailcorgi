import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, Copy, Download, ExternalLink, MousePointerClick } from 'lucide-react'
import type { ActionOutput } from '../../../../server/registry.ts'
import { callAction, useAction, useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle, useSession } from '../../lib/session.tsx'
import { Banner, Button, Card, cx, EmptyState, PageHeader, Skeleton, StatusBadge, Table } from '../../ui/index.tsx'
import { AvatarContact, formatCompact, ImageFavicon, SegmentToggle, TextStatus } from '../../ui/mailcheap.tsx'
import { Chart } from '../overview/Charts.tsx'

type ReportTab = 'overview' | 'clickmap' | 'links' | 'recipients' | 'inboxes'
type RecipientFilter = 'all' | 'opened' | 'clicked' | 'did_not_open' | 'not_delivered' | 'bounced' | 'unsubscribed'

const PROVIDER_DOMAIN: Record<string, string> = {
  gmail: 'gmail.com',
  'google workspace': 'google.com',
  apple: 'icloud.com',
  icloud: 'icloud.com',
  outlook: 'outlook.com',
  microsoft: 'microsoft.com',
  yahoo: 'yahoo.com',
  proton: 'proton.me',
  fastmail: 'fastmail.com',
}

function AvgDelta({ value, avg }: { value: number; avg?: number | null }) {
  if (avg === undefined || avg === null) return null
  const diff = value - avg
  if (Math.abs(diff) < 0.05) return <span className="text-xs text-muted-foreground">on avg</span>
  const good = diff > 0
  const Icon = good ? ArrowUpRight : ArrowDownRight
  return (
    <span className={cx('inline-flex items-center gap-0.5 text-xs font-medium tabular-nums', good ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
      <Icon className="size-3" aria-hidden />
      {good ? '+' : ''}
      {diff.toFixed(1)}% vs avg
    </span>
  )
}

export function CampaignReport() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { account } = useSession()
  const [tab, setTab] = useState<ReportTab>('overview')
  const [status, setStatus] = useState<RecipientFilter>('all')
  const [after, setAfter] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [selectedLinkUrl, setSelectedLinkUrl] = useState<string | null>(null)

  const report = useActionQuery('stats.report', { campaignId: id }, { refetchInterval: (q) => (q.state.data && q.state.data.updatedAt === null ? 3_000 : 30_000) })
  const recipients = useActionQuery('stats.recipients', { campaignId: id, status, after, limit: 50 }, { enabled: tab === 'recipients' })
  const preview = useActionQuery('campaigns.preview', { campaignId: id }, { enabled: tab === 'clickmap' })
  const duplicate = useAction('campaigns.duplicate', { onSuccess: (c) => navigate(`/campaigns/${c.id}`) })

  const data = report.data
  useDocumentTitle(data?.campaign.subject ? `${data.campaign.subject} · Report` : 'Campaign report')
  const canExport = account?.owner || account?.grants[data?.campaign.newsletterId ?? ''] === 'admin'

  const totalUniqueClicks = useMemo(() => (data?.links ?? []).reduce((sum, l) => sum + l.unique_clicks, 0), [data?.links])
  const sortedLinks = useMemo(() => [...(data?.links ?? [])].sort((a, b) => b.unique_clicks - a.unique_clicks || b.clicks - a.clicks), [data?.links])

  // Inject MailCheap-style click badge overlay into email preview HTML for Click Map tab
  const annotatedHtml = useMemo(() => {
    const html = preview.data?.email.html
    if (!html || !sortedLinks.length) return html ?? ''
    const byUrl = new Map(sortedLinks.map((l, idx) => [l.url, { rank: idx + 1, unique: l.unique_clicks, total: l.clicks, pct: totalUniqueClicks > 0 ? Math.round((l.unique_clicks / totalUniqueClicks) * 100) : 0 }]))
    const styleTag = `<style>
      .mc-click-pill { display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:1px 7px;border-radius:999px;background:#111;color:#fff;font:600 11px/18px -apple-system,BlinkMacSystemFont,sans-serif;vertical-align:middle;box-shadow:0 2px 6px rgba(0,0,0,.25);text-decoration:none !important; }
      .mc-click-hot { outline:2px solid #10b981 !important;outline-offset:2px;border-radius:4px; }
    </style>`
    const replaced = html.replace(/<a\b([^>]*href=["']([^"']+)["'][^>]*)>([\s\S]*?)<\/a>/gi, (match, attrs: string, href: string, inner: string) => {
      const info = byUrl.get(href)
      if (!info) return match
      const hot = selectedLinkUrl === href ? ' class="mc-click-hot"' : ''
      return `<a${attrs}${hot}>${inner}<span class="mc-click-pill">#${info.rank} · ${info.pct}% (${info.unique})</span></a>`
    })
    return replaced.includes('</head>') ? replaced.replace('</head>', `${styleTag}</head>`) : styleTag + replaced
  }, [preview.data?.email.html, sortedLinks, totalUniqueClicks, selectedLinkUrl])

  async function download() {
    setExporting(true)
    setError('')
    try {
      let cursor: number | null = 0
      const parts: string[] = []
      do {
        const page: ActionOutput<'stats.exportRecipients'> = await callAction('stats.exportRecipients', { campaignId: id, status, after: cursor, limit: 500 })
        parts.push(cursor ? page.csv.slice(page.csv.indexOf('\r\n') + 2) : page.csv)
        cursor = page.next
      } while (cursor !== null)
      const url = URL.createObjectURL(new Blob(parts, { type: 'text/csv;charset=utf-8' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `campaign-${id}-recipients.csv`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed. Try again.')
    } finally {
      setExporting(false)
    }
  }

  const recipientFilters: { id: RecipientFilter; label: string; count?: number }[] = [
    { id: 'all', label: 'All', count: data?.recipientCounts.all },
    { id: 'opened', label: 'Opened', count: data?.recipientCounts.opened },
    { id: 'clicked', label: 'Clicked', count: data?.recipientCounts.clicked },
    { id: 'did_not_open', label: "Didn't open", count: data?.recipientCounts.didNotOpen },
    { id: 'not_delivered', label: 'Not delivered', count: data?.recipientCounts.notDelivered },
    { id: 'bounced', label: 'Bounced', count: data?.recipientCounts.bounced },
    { id: 'unsubscribed', label: 'Unsubscribed', count: data?.recipientCounts.unsubscribed },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        parent={{ label: 'Campaigns', to: '/campaigns' }}
        title={data?.campaign.subject || 'Campaign report'}
        meta={
          data ? (
            <span className="inline-flex items-center gap-2">
              <TextStatus tone={data.campaign.status === 'sent' ? 'good' : 'wait'} label={data.campaign.status[0]!.toUpperCase() + data.campaign.status.slice(1)} />
              {data.campaign.sentAt && <span className="text-xs text-muted-foreground">· Sent {new Date(data.campaign.sentAt).toLocaleString()}</span>}
            </span>
          ) : undefined
        }
        action={
          <div className="flex items-center gap-2">
            <Button size="sm" icon={<Copy />} loading={duplicate.isPending} onClick={() => duplicate.mutate({ campaignId: id })}>
              Duplicate
            </Button>
            {canExport && (
              <Button size="sm" icon={<Download />} loading={exporting} onClick={() => void download()}>
                Export CSV
              </Button>
            )}
          </div>
        }
      />

      {(report.error || error) && <Banner kind="danger">{report.error?.message || error}</Banner>}
      {report.isPending && <Skeleton className="h-48 w-full rounded-xl" />}

      {data && (
        <>
          {/* MailCheap 4-cell Hero KPI Strip */}
          <Card className="animate-enter overflow-hidden">
            <div className="grid divide-y divide-border/60 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Delivered</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{data.counts.delivered.toLocaleString()}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">of {data.counts.sent.toLocaleString()}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {data.counts.bounces} bounced · {data.counts.complaints} complaints
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Opened</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{data.counts.openRate.toFixed(1)}%</span>
                  <AvgDelta value={data.counts.openRate} avg={data.newsletterAverage?.openRate} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">{data.counts.opens.toLocaleString()} unique opens</p>
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Clicked</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{data.counts.clickRate.toFixed(1)}%</span>
                  <AvgDelta value={data.counts.clickRate} avg={data.newsletterAverage?.clickRate} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {data.counts.clicks.toLocaleString()} unique · {data.counts.clickToOpen.toFixed(1)}% CTOR
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Unsubscribed</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{data.counts.unsubscribes.toLocaleString()}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {data.counts.sent > 0 ? ((data.counts.unsubscribes / data.counts.sent) * 100).toFixed(2) : '0.00'}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Opted out from this issue</p>
              </div>
            </div>
          </Card>

          <SegmentToggle
            value={tab}
            onChange={setTab}
            options={[
              { id: 'overview', label: 'Overview' },
              { id: 'clickmap', label: 'Click map' },
              { id: 'links', label: `Links (${data.links.length})` },
              { id: 'recipients', label: `Recipients (${formatCompact(data.recipientCounts.all)})` },
              { id: 'inboxes', label: `Inboxes (${data.providers.length})` },
            ]}
          />

          {tab === 'overview' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="p-5">
                <div className="mb-3 flex items-baseline justify-between">
                  <h2 className="text-sm font-medium text-foreground">Opens · first 48 hours</h2>
                  <span className="text-xs text-muted-foreground">{data.updatedAt === null ? 'Preparing…' : `Updated ${new Date(data.updatedAt).toLocaleTimeString()}`}</span>
                </div>
                <Chart label="Opens in the first 48 hours" kind="bar" points={data.timeline.map((p) => ({ label: `${p.hour}h`, value: p.opens }))} />
              </Card>
              <Card className="p-5">
                <div className="mb-3 flex items-baseline justify-between">
                  <h2 className="text-sm font-medium text-foreground">Clicks · first 48 hours</h2>
                  <span className="text-xs text-muted-foreground tabular-nums">{data.counts.clicks.toLocaleString()} unique</span>
                </div>
                <Chart label="Clicks in the first 48 hours" kind="bar" points={data.timeline.map((p) => ({ label: `${p.hour}h`, value: p.clicks }))} />
              </Card>
            </div>
          )}

          {tab === 'clickmap' && (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <Card className="overflow-hidden">
                <div className="flex h-11 items-center justify-between border-b border-border/60 px-4">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <MousePointerClick className="size-4 text-muted-foreground" />
                    Visual click map
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">{totalUniqueClicks.toLocaleString()} unique link clicks</span>
                </div>
                {preview.isPending ? (
                  <div className="p-6">
                    <Skeleton className="h-[520px] w-full" />
                  </div>
                ) : annotatedHtml ? (
                  <iframe
                    title="Campaign click map preview"
                    sandbox="allow-same-origin"
                    srcDoc={annotatedHtml}
                    className="h-[620px] w-full bg-white"
                  />
                ) : (
                  <EmptyState plain title="Preview unavailable" body="No HTML content is available for this issue." />
                )}
              </Card>

              <Card className="h-fit overflow-hidden">
                <div className="flex h-11 items-center justify-between border-b border-border/60 px-4">
                  <h2 className="text-sm font-medium text-foreground">Ranked links</h2>
                  <span className="text-xs text-muted-foreground">Click to highlight</span>
                </div>
                {sortedLinks.length ? (
                  <ul className="divide-y divide-border/50">
                    {sortedLinks.map((link, idx) => {
                      const pct = totalUniqueClicks > 0 ? Math.round((link.unique_clicks / totalUniqueClicks) * 100) : 0
                      const active = selectedLinkUrl === link.url
                      return (
                        <li key={link.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedLinkUrl(active ? null : link.url)}
                            className={cx('flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-muted/40', active && 'bg-muted/60')}
                          >
                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background tabular-nums">{idx + 1}</span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <ImageFavicon domainOrUrl={link.url} size={14} />
                                <span className="truncate text-xs font-medium text-foreground" title={link.url}>
                                  {link.url.replace(/^https?:\/\//, '')}
                                </span>
                              </div>
                              <div className="mt-1.5 flex items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                                </div>
                                <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
                                  {pct}% · {link.unique_clicks}
                                </span>
                              </div>
                            </div>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <EmptyState plain title="No links tracked" body="Links in sent issues appear here." />
                )}
              </Card>
            </div>
          )}

          {tab === 'links' && (
            sortedLinks.length ? (
              <Table
                head={
                  <tr>
                    <th>Link</th>
                    <th className="text-right">Unique clicks</th>
                    <th className="text-right">Total clicks</th>
                    <th className="w-40">Share</th>
                  </tr>
                }
              >
                {sortedLinks.map((link) => {
                  const pct = totalUniqueClicks > 0 ? Math.round((link.unique_clicks / totalUniqueClicks) * 100) : 0
                  return (
                    <tr key={link.id}>
                      <td className="max-w-md">
                        <a href={link.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-2 font-medium text-foreground hover:underline">
                          <ImageFavicon domainOrUrl={link.url} size={15} />
                          <span className="truncate">{link.url}</span>
                          <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                        </a>
                      </td>
                      <td className="text-right font-medium tabular-nums">{link.unique_clicks.toLocaleString()}</td>
                      <td className="text-right text-muted-foreground tabular-nums">{link.clicks.toLocaleString()}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{pct}%</span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </Table>
            ) : (
              <EmptyState title="No tracked links" body="Add links to your next campaign to see click results here." />
            )
          )}

          {tab === 'recipients' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {recipientFilters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setStatus(f.id)
                      setAfter(0)
                    }}
                    className={cx(
                      'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors',
                      status === f.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span>{f.label}</span>
                    {f.count !== undefined && <span className="opacity-70 tabular-nums">{f.count.toLocaleString()}</span>}
                  </button>
                ))}
              </div>

              {recipients.error && <Banner kind="danger">{recipients.error.message}</Banner>}
              {recipients.isPending ? (
                <Skeleton className="h-48 w-full rounded-xl" />
              ) : recipients.data?.items.length ? (
                <>
                  <Table
                    head={
                      <tr>
                        <th>Subscriber</th>
                        <th>Status</th>
                        <th>Opened</th>
                        <th>Clicked</th>
                      </tr>
                    }
                  >
                    {recipients.data.items.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.contact_id ? (
                            <Link to={`/contacts/${r.contact_id}`} className="flex items-center gap-2.5 hover:underline">
                              <AvatarContact email={r.email} name={r.contact_name ?? undefined} size={24} />
                              <span className="min-w-0">
                                <span className="block truncate font-medium text-foreground">{r.email}</span>
                                {r.contact_name && <span className="block truncate text-xs text-muted-foreground">{r.contact_name}</span>}
                              </span>
                            </Link>
                          ) : (
                            <div className="flex items-center gap-2.5">
                              <AvatarContact email={r.email} size={24} />
                              <span className="truncate font-medium text-foreground">{r.email}</span>
                            </div>
                          )}
                        </td>
                        <td>
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="text-xs text-muted-foreground tabular-nums">{r.opened_at === null ? '—' : new Date(r.opened_at).toLocaleString()}</td>
                        <td className="text-xs text-muted-foreground tabular-nums">{r.clicked_at === null ? '—' : new Date(r.clicked_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </Table>
                  {(after > 0 || recipients.data.next != null) && (
                    <div className="flex gap-2">
                      {after > 0 && (
                        <Button size="sm" onClick={() => setAfter(0)}>
                          First page
                        </Button>
                      )}
                      {recipients.data.next != null && (
                        <Button size="sm" onClick={() => setAfter(recipients.data?.next ?? 0)}>
                          Next page
                        </Button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <EmptyState title="No recipients match" body="Try a different filter or wait for delivery updates." />
              )}
            </div>
          )}

          {tab === 'inboxes' && (
            data.providers.length ? (
              <Table
                head={
                  <tr>
                    <th>Inbox provider</th>
                    <th className="text-right">Sent</th>
                    <th className="text-right">Delivered</th>
                    <th className="text-right">Open rate</th>
                    <th className="text-right">Click rate</th>
                    <th className="text-right">Bounces</th>
                  </tr>
                }
              >
                {data.providers.map((p) => {
                  const dom = PROVIDER_DOMAIN[p.provider.toLowerCase()] ?? (p.provider.includes('.') ? p.provider : null)
                  return (
                    <tr key={p.provider}>
                      <td>
                        <span className="inline-flex items-center gap-2 font-medium text-foreground">
                          <ImageFavicon domainOrUrl={dom} size={15} />
                          {p.provider}
                        </span>
                      </td>
                      <td className="text-right tabular-nums">{p.sent.toLocaleString()}</td>
                      <td className="text-right tabular-nums">{p.delivered.toLocaleString()}</td>
                      <td className="text-right font-medium tabular-nums">{p.openRate.toFixed(1)}%</td>
                      <td className="text-right tabular-nums">{p.clickRate.toFixed(1)}%</td>
                      <td className="text-right text-muted-foreground tabular-nums">{p.bounces.toLocaleString()}</td>
                    </tr>
                  )
                })}
              </Table>
            ) : (
              <EmptyState title="No provider breakdown yet" body="Breakdowns appear after sending and refresh within five minutes." />
            )
          )}
        </>
      )}
    </div>
  )
}
