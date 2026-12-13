import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, Mail, Plus } from 'lucide-react'
import { useAction, useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle, useSession } from '../../lib/session.tsx'
import { Banner, Button, Card, cx, EmptyState, LinkButton, PageHeader, Skeleton, sourceLabel } from '../../ui/index.tsx'
import { formatCompact, ImageFavicon, SegmentToggle, TextStatus } from '../../ui/mailcheap.tsx'
import { Chart } from './Charts.tsx'

const RANGES = [
  { id: '1', label: '24h' },
  { id: '7', label: '7d' },
  { id: '30', label: '30d' },
  { id: '90', label: '90d' },
  { id: '365', label: '1y' },
  { id: 'all', label: 'All' },
] as const

type RangeId = (typeof RANGES)[number]['id']

function DeltaPill({ current, previous, suffix = '', invert = false }: { current: number; previous?: number | null; suffix?: string; invert?: boolean }) {
  if (previous === undefined || previous === null) return null
  const diff = current - previous
  if (Math.abs(diff) < 0.05) return <span className="text-xs text-muted-foreground tabular-nums">0{suffix}</span>
  const positive = diff > 0
  const good = invert ? !positive : positive
  const Icon = positive ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cx(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums',
        good ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/10 text-red-700 dark:text-red-400',
      )}
    >
      <Icon className="size-3" aria-hidden />
      {positive ? '+' : ''}
      {suffix === '%' ? diff.toFixed(1) : formatCompact(Math.round(diff))}
      {suffix}
    </span>
  )
}

function campaignTone(status: string): 'good' | 'wait' | 'bad' | 'none' {
  if (status === 'sent') return 'good'
  if (status === 'sending' || status === 'scheduled') return 'wait'
  if (status === 'paused' || status === 'failed') return 'bad'
  return 'none'
}

export function Overview() {
  useDocumentTitle('Overview')
  const { current } = useSession()
  const navigate = useNavigate()
  const [range, setRange] = useState<RangeId>('30')
  const [compare, setCompare] = useState(true)
  const query = useActionQuery('stats.overview', { newsletterId: current?.id ?? '', range }, { enabled: !!current, refetchInterval: 60_000 })
  const createCampaign = useAction('campaigns.create', {
    invalidate: ['campaigns.list'],
    onSuccess: (c) => navigate(`/campaigns/${c.id}`),
  })

  if (!current) {
    return <EmptyState icon={<Mail />} title="Create your newsletter" body="Create a newsletter to see subscriber growth and campaign results." action={<LinkButton to="/welcome" variant="primary">Create newsletter</LinkButton>} />
  }

  const data = query.data
  const showCompare = compare && range !== 'all' && !!data?.previous

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Overview"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentToggle options={[...RANGES]} value={range} onChange={setRange} />
            {range !== 'all' && (
              <button
                type="button"
                onClick={() => setCompare((c) => !c)}
                className={cx(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                  compare ? 'border-foreground/20 bg-muted text-foreground' : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                <span className={cx('size-1.5 rounded-full', compare ? 'bg-foreground' : 'bg-muted-foreground/40')} aria-hidden />
                Compare
              </button>
            )}
            <Button variant="primary" size="md" icon={<Plus />} loading={createCampaign.isPending} onClick={() => createCampaign.mutate({ newsletterId: current.id })}>
              New campaign
            </Button>
          </div>
        }
      />

      {query.error && <Banner kind="danger">{query.error.message}</Banner>}

      {!data && query.isPending && (
        <div className="space-y-4">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      )}

      {data && (
        <>
          {/* Subscribers & Growth Card (MailCheap 1:1) */}
          <Card className="animate-enter p-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Subscribers</p>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <p className="text-3xl font-semibold tracking-tight tabular-nums">{data.subscribers.toLocaleString()}</p>
                  <span className={cx('text-sm font-medium tabular-nums', data.netNew >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
                    {data.netNew >= 0 ? '+' : ''}
                    {data.netNew.toLocaleString()} net
                  </span>
                  {showCompare && <DeltaPill current={data.netNew} previous={data.previous?.netNew} />}
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 rounded-full bg-emerald-500" aria-hidden />
                  Current period
                </span>
                {showCompare && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 border-t border-dashed border-muted-foreground" aria-hidden />
                    Previous period
                  </span>
                )}
              </div>
            </div>
            <Chart
              label="Subscribers over time"
              kind="line"
              tone="emerald"
              compare={showCompare}
              points={data.growth.map((p, idx) => ({
                label: p.day.slice(5),
                value: p.subscribers,
                prev: data.previous?.growth[idx]?.subscribers,
              }))}
            />
          </Card>

          {/* MailCheap Emails KPI Strip + Sends Bar Chart */}
          <Card className="animate-enter overflow-hidden" style={{ '--stagger': 1 } as React.CSSProperties}>
            <div className="grid divide-y divide-border/60 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Emails sent</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{formatCompact(data.emails.sent)}</span>
                  {showCompare && <DeltaPill current={data.emails.sent} previous={data.previous?.emails.sent} />}
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">{data.emails.deliveredRate.toFixed(1)}% delivered</p>
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Open rate</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{data.emails.openRate.toFixed(1)}%</span>
                  {showCompare && <DeltaPill current={data.emails.openRate} previous={data.previous?.emails.openRate} suffix="%" />}
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">{data.emails.opens.toLocaleString()} unique opens</p>
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Click rate</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{data.emails.clickRate.toFixed(1)}%</span>
                  {showCompare && <DeltaPill current={data.emails.clickRate} previous={data.previous?.emails.clickRate} suffix="%" />}
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">{data.emails.clicks.toLocaleString()} unique clicks</p>
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Website views</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{formatCompact(data.pageViews)}</span>
                  {showCompare && <DeltaPill current={data.pageViews} previous={data.previous?.pageViews} />}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Archive &amp; signup pages</p>
              </div>
            </div>
            {data.sends.some((s) => s.sent > 0) && (
              <div className="border-t border-border/60 px-5 pt-4 pb-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Emails sent per day</p>
                <Chart
                  label="Emails sent per day"
                  kind="bar"
                  height={110}
                  points={data.sends.map((s) => ({ label: s.day.slice(5), value: s.sent }))}
                />
              </div>
            )}
          </Card>

          {/* Recent Campaigns */}
          <Card className="animate-enter overflow-hidden" style={{ '--stagger': 2 } as React.CSSProperties}>
            <div className="flex h-12 items-center justify-between border-b border-border/60 px-4">
              <h2 className="text-sm font-medium text-foreground">Recent campaigns</h2>
              <Link to="/campaigns" className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                View all
              </Link>
            </div>
            {data.campaigns.length ? (
              <ul className="divide-y divide-border/50">
                {data.campaigns.map((c) => (
                  <li key={c.id}>
                    <Link to={`/campaigns/${c.id}/report`} className="flex flex-wrap items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/40">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{c.subject || 'Untitled issue'}</p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                          <TextStatus tone={campaignTone(c.status)} label={c.status[0]!.toUpperCase() + c.status.slice(1)} className="text-xs" />
                          {c.sentAt && <span>· {new Date(c.sentAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-6 text-right tabular-nums">
                        <div>
                          <p className="text-sm font-medium text-foreground">{formatCompact(c.counts.sent)}</p>
                          <p className="text-xs text-muted-foreground">Sent</p>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">{c.counts.openRate.toFixed(1)}%</p>
                          <p className="text-xs text-muted-foreground">Opened</p>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">{c.counts.clickRate.toFixed(1)}%</p>
                          <p className="text-xs text-muted-foreground">Clicked</p>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                plain
                icon={<Mail />}
                title="No campaigns sent yet"
                body="Write your first issue and send it to your subscribers."
                action={
                  <Button variant="primary" size="sm" onClick={() => createCampaign.mutate({ newsletterId: current.id })}>
                    Write an issue
                  </Button>
                }
              />
            )}
          </Card>

          {/* Sources + Website Breakdowns */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="animate-enter overflow-hidden" style={{ '--stagger': 3 } as React.CSSProperties}>
              <div className="flex h-12 items-center justify-between border-b border-border/60 px-4">
                <h2 className="text-sm font-medium text-foreground">Subscriber sources</h2>
                <Link to="/contacts" className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                  Contacts
                </Link>
              </div>
              {data.sources.length ? (
                <ul className="divide-y divide-border/50">
                  {data.sources.map((s) => (
                    <li key={s.source} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="truncate font-medium text-foreground">{sourceLabel(s.source)}</span>
                      <span className="flex shrink-0 items-center gap-4 text-xs tabular-nums">
                        <span className="text-emerald-600 dark:text-emerald-400">+{s.added.toLocaleString()}</span>
                        {s.removed > 0 && <span className="text-muted-foreground">-{s.removed.toLocaleString()}</span>}
                        <span className="w-12 text-right font-medium text-foreground">{s.net.toLocaleString()}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState plain title="No subscriber activity" body="Import contacts or share your signup form." />
              )}
            </Card>

            <Card className="animate-enter overflow-hidden" style={{ '--stagger': 4 } as React.CSSProperties}>
              <div className="flex h-12 items-center justify-between border-b border-border/60 px-4">
                <h2 className="text-sm font-medium text-foreground">Top referrers &amp; pages</h2>
                <span className="text-xs text-muted-foreground tabular-nums">{data.pageViews.toLocaleString()} views</span>
              </div>
              {data.website.length ? (
                <ul className="divide-y divide-border/50">
                  {data.website
                    .filter((w) => w.dimension === 'referrer' || w.dimension === 'path')
                    .slice(0, 8)
                    .map((w) => (
                      <li key={`${w.dimension}:${w.value}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          {w.dimension === 'referrer' && w.value ? <ImageFavicon domainOrUrl={w.value} size={14} /> : null}
                          <span className="truncate text-foreground">{w.value || 'Direct'}</span>
                          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground uppercase">{w.dimension}</span>
                        </span>
                        <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">{w.views.toLocaleString()}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                <EmptyState plain title="No website views yet" body="Publish an issue and share your newsletter page." />
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
