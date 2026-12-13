import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BadgeCheck,
  Bell,
  CircleAlert,
  CircleCheck,
  CirclePause,
  FileUp,
  FileWarning,
  MailX,
  Send,
  ShieldAlert,
  TriangleAlert,
  UserPlus,
} from 'lucide-react'
import { useAction, useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle } from '../../lib/session.tsx'
import { Banner, Button, Card, cx, EmptyState, PageHeader, Popover, Skeleton } from '../../ui/index.tsx'
import { formatRelativeShort } from '../../ui/mailcheap.tsx'
import type { Feature } from '../../app/feature.ts'

const KIND_ICON: Record<string, typeof Bell> = {
  import_finished: FileUp,
  import_failed: FileWarning,
  campaign_sent: Send,
  campaign_paused: CirclePause,
  campaign_failed: MailX,
  domain_verified: BadgeCheck,
  domain_failed: TriangleAlert,
  account_blocked: ShieldAlert,
  account_protection: ShieldAlert,
  invite_accepted: UserPlus,
  plan_limit_near: CircleAlert,
}

const TONE_TILE: Record<string, string> = {
  ok: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
  warn: 'bg-amber-500/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
  danger: 'bg-red-500/10 text-red-600 dark:bg-red-500/15 dark:text-red-400',
  info: 'bg-sky-500/10 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
}

function safePath(href: string): string {
  return href.startsWith('/') && !href.startsWith('//') ? href : '/'
}

export function NotificationsBell({ variant = 'sidebar' }: { variant?: 'sidebar' | 'header' }) {
  const query = useActionQuery('notifications.list', {}, { refetchInterval: 60_000 })
  const mark = useAction('notifications.markRead', { invalidate: ['notifications.list'] })
  const unread = query.data?.unread ?? 0
  const items = query.data?.items ?? []
  const prevUnread = useRef(unread)
  const [ringKey, setRingKey] = useState(0)
  const [freshIds, setFreshIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    if (unread > prevUnread.current) {
      setRingKey((k) => k + 1)
    }
    prevUnread.current = unread
  }, [unread])

  const isSidebar = variant === 'sidebar'
  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'

  const markVisibleRead = () => {
    const unreadIds = items.filter((n) => n.read_at === null).map((n) => n.id)
    if (unreadIds.length) {
      setFreshIds(new Set(unreadIds))
      mark.mutate({ ids: unreadIds })
    }
  }

  const bell = (
    <span className="relative grid shrink-0 place-items-center">
      <Bell key={ringKey} className={cx('size-4', ringKey > 0 && 'animate-ring')} aria-hidden />
      {unread > 0 && (
        <span
          aria-hidden
          className={cx(
            'animate-icon-in absolute -top-1.5 -right-2.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-red-500 px-[3px] text-[9px] leading-none font-semibold text-white tabular-nums ring-2 ring-background',
            isSidebar && 'hidden sidebar-folded:grid',
          )}
        >
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </span>
  )

  return (
    <Popover
      align={isSidebar ? 'start' : 'end'}
      side="bottom"
      width={368}
      role="dialog"
      trigger={({ ref, onClick, ...props }) =>
        isSidebar ? (
          <button
            ref={ref}
            type="button"
            {...props}
            onClick={() => {
              onClick()
              if (!props['aria-expanded']) markVisibleRead()
            }}
            aria-label={label}
            className="flex h-9 w-full items-center gap-2.5 overflow-hidden rounded-lg pr-3 pl-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors duration-150 hover:bg-muted/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="transition-[translate] duration-250 ease-drawer motion-reduce:transition-none sidebar-folded:translate-x-1">{bell}</span>
            <span className="sidebar-label">Notifications</span>
            {unread > 0 && (
              <span
                aria-hidden
                className="sidebar-label animate-icon-in ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] leading-none font-semibold text-white tabular-nums"
              >
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </button>
        ) : (
          <button
            ref={ref}
            type="button"
            {...props}
            onClick={() => {
              onClick()
              if (!props['aria-expanded']) markVisibleRead()
            }}
            aria-label={label}
            title={label}
            className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {bell}
          </button>
        )
      }
    >
      {(close) => (
        <div className="-m-1 flex max-h-[min(34rem,80vh)] flex-col overflow-hidden">
          <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border/60 pr-2 pl-4">
            <h2 className="text-sm font-semibold text-foreground">Notifications</h2>
            {freshIds.size > 0 && <span className="text-xs text-muted-foreground tabular-nums">{freshIds.size} new</span>}
            {items.some((n) => n.read_at === null) && (
              <Button
                variant="ghost"
                size="xs"
                className="ml-auto text-muted-foreground"
                loading={mark.isPending}
                onClick={() => mark.mutate({ ids: items.filter((n) => n.read_at === null).map((n) => n.id) })}
              >
                Mark all read
              </Button>
            )}
          </div>
          {query.isPending ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <span className="mb-3 grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                <Bell className="size-4" aria-hidden />
              </span>
              <p className="text-sm font-medium text-foreground">No notifications</p>
              <p className="mt-1 text-xs text-muted-foreground">Campaign results, imports and account updates show up here.</p>
            </div>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto overscroll-contain">
              {items.map((n) => {
                const Icon = KIND_ICON[n.kind] ?? (n.tone === 'ok' ? CircleCheck : Bell)
                const isFresh = n.read_at === null || freshIds.has(n.id)
                return (
                  <li key={n.id}>
                    <Link
                      to={safePath(n.href)}
                      onClick={() => {
                        if (!n.read_at) mark.mutate({ ids: [n.id] })
                        close()
                      }}
                      className={cx('flex gap-3 px-4 py-3 transition-colors hover:bg-muted/50', isFresh && 'bg-sky-500/[0.04]')}
                    >
                      <span className={cx('grid size-8 shrink-0 place-items-center rounded-lg', TONE_TILE[n.tone] ?? TONE_TILE.info)}>
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
                            {isFresh && <span className="size-1.5 shrink-0 rounded-full bg-sky-500" aria-hidden />}
                            <span className="truncate">{n.title}</span>
                          </span>
                          <time
                            className="shrink-0 text-xs text-muted-foreground tabular-nums"
                            dateTime={new Date(n.created_at).toISOString()}
                            title={new Date(n.created_at).toLocaleString()}
                          >
                            {formatRelativeShort(n.created_at)}
                          </time>
                        </span>
                        {n.body && <p className="mt-0.5 line-clamp-3 text-[13px] leading-5 text-muted-foreground">{n.body}</p>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="border-t border-border/60 p-2 text-center">
            <Link to="/notifications" onClick={close} className="block rounded-md py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </Popover>
  )
}

function NotificationsPage() {
  useDocumentTitle('Notifications')
  const [cursor, setCursor] = useState<{ before: number; beforeId: string } | undefined>()
  const query = useActionQuery('notifications.list', cursor ?? {})
  const mark = useAction('notifications.markRead', { invalidate: ['notifications.list'] })
  const items = query.data?.items ?? []
  const unreadIds = items.filter((n) => n.read_at === null).map((n) => n.id)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notifications"
        action={
          unreadIds.length > 0 ? (
            <Button size="sm" loading={mark.isPending} onClick={() => mark.mutate({ ids: unreadIds })}>
              Mark all read
            </Button>
          ) : undefined
        }
      />
      {(query.error || mark.error) && <Banner kind="danger">{query.error?.message || mark.error?.message}</Banner>}
      {query.isPending ? (
        <Card className="p-4">
          <Skeleton className="h-32 w-full" />
        </Card>
      ) : items.length ? (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border/50">
            {items.map((n) => {
              const Icon = KIND_ICON[n.kind] ?? Bell
              return (
                <li key={n.id}>
                  <Link
                    to={safePath(n.href)}
                    onClick={() => {
                      if (!n.read_at) mark.mutate({ ids: [n.id] })
                    }}
                    className={cx('flex items-start gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/40', n.read_at === null && 'bg-sky-500/[0.04]')}
                  >
                    <span className={cx('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', TONE_TILE[n.tone] ?? TONE_TILE.info)}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{n.title}</p>
                        <time className="shrink-0 text-xs text-muted-foreground tabular-nums" dateTime={new Date(n.created_at).toISOString()}>
                          {new Date(n.created_at).toLocaleString()}
                        </time>
                      </div>
                      {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      ) : (
        <EmptyState icon={<Bell />} title="No notifications" body="Campaign results, imports and account updates appear here." />
      )}
      {(cursor !== undefined || items.length === 50) && (
        <div className="flex gap-2">
          {cursor !== undefined && <Button onClick={() => setCursor(undefined)}>Newest</Button>}
          {items.length === 50 && (
            <Button
              onClick={() => {
                const last = items.at(-1)
                if (last) setCursor({ before: last.created_at, beforeId: last.id })
              }}
            >
              Show older
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export const notificationsFeature: Feature = { name: 'notifications', routes: [{ path: 'notifications', element: <NotificationsPage /> }] }
