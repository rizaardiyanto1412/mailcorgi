import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Check,
  ChevronsUpDown,
  CircleHelp,
  CreditCard,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu as MenuIcon,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Users,
  Workflow,
  X,
} from 'lucide-react'
import { readLocal, useIsOwner, useSession, useTheme, writeLocal, type Theme } from '../lib/session.tsx'
import { api, useActionQuery } from '../lib/api.ts'
import { Banner, cx, Logo, MenuDivider, MenuItem, MenuLabel, Popover } from '../ui/index.tsx'
import { AvatarContact, AvatarNewsletter } from '../ui/mailcheap.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { NotificationsBell } from '../features/notifications/index.tsx'
import { PanelGetStarted } from './PanelGetStarted.tsx'

const SIDEBAR_KEY = 'mc-sidebar-collapsed'
const PEEK_ENTER_MS = 100
const PEEK_LEAVE_MS = 150

const navLinkClass = (active: boolean) =>
  cx(
    'flex h-9 items-center gap-2.5 overflow-hidden rounded-lg pr-3 pl-2.5 text-sm font-medium whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50',
    active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
  )

interface NavItemDef {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  end?: boolean
}

function NewsletterSwitcher({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  const { current, setCurrent, account } = useSession()
  const groups = useActionQuery('team.newsletters', {}, { staleTime: 30_000 })
  const [switchError, setSwitchError] = useState('')
  const navigate = useNavigate()

  const select = async (accountId: string, newsletterId: string) => {
    try {
      if (accountId === account?.id) setCurrent(newsletterId)
      else {
        await api.post('/auth/account', { accountId })
        writeLocal(`mc-current:${accountId}`, newsletterId)
        window.location.assign('/')
      }
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : 'Could not switch newsletters.')
    }
  }

  return (
    <Popover
      width={240}
      trigger={({ ref, ...props }) =>
        compact ? (
          <button
            ref={ref}
            type="button"
            {...props}
            className="flex h-9 max-w-[190px] items-center gap-2 rounded-lg px-2 text-left transition-colors hover:bg-muted"
          >
            <AvatarNewsletter name={current?.name} imageUrl={current?.iconKey ? `/img/${current.iconKey}` : current?.logoKey ? `/img/${current.logoKey}` : null} size={20} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{current?.name ?? 'Newsletter'}</span>
            <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        ) : (
          <button
            ref={ref}
            type="button"
            {...props}
            className="flex h-11 w-full items-center gap-2.5 overflow-hidden rounded-xl bg-card pr-3 pl-2.5 text-left shadow-border transition-[box-shadow,background-color] duration-150 outline-none hover:shadow-border-hover focus-visible:ring-3 focus-visible:ring-ring/50 sidebar-folded:justify-center sidebar-folded:px-0"
          >
            <AvatarNewsletter name={current?.name} imageUrl={current?.iconKey ? `/img/${current.iconKey}` : current?.logoKey ? `/img/${current.logoKey}` : null} size={24} />
            <span className="sidebar-label min-w-0 flex-1 truncate text-sm font-medium text-foreground">{current?.name ?? 'Pick a newsletter'}</span>
            <ChevronsUpDown className="sidebar-label size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        )
      }
    >
      {(close) => (
        <>
          {(switchError || groups.error) && (
            <p role="alert" className="px-2 py-1 text-xs text-destructive">
              {switchError || groups.error?.message}
            </p>
          )}
          {groups.isPending && <MenuLabel>Loading newsletters…</MenuLabel>}
          {groups.data?.accounts.map((a) => (
            <div key={a.id}>
              <MenuLabel>{a.owner ? 'Newsletters' : `Shared with you · ${a.name}`}</MenuLabel>
              {!a.newsletters.length && <MenuLabel>No newsletters yet</MenuLabel>}
              {a.newsletters.map((n) => (
                <MenuItem
                  key={n.id}
                  checked={a.id === account?.id && n.id === current?.id}
                  icon={<AvatarNewsletter name={n.name} size={20} />}
                  onSelect={() => {
                    void select(a.id, n.id)
                    close()
                    onNavigate?.()
                  }}
                >
                  {n.name}
                </MenuItem>
              ))}
            </div>
          ))}
          <MenuDivider />
          {account?.owner && (
            <MenuItem
              icon={<Plus />}
              onSelect={() => {
                close()
                onNavigate?.()
                navigate('/welcome')
              }}
            >
              Add a newsletter
            </MenuItem>
          )}
          <MenuItem
            icon={<Settings />}
            onSelect={() => {
              close()
              onNavigate?.()
              navigate('/settings')
            }}
          >
            Newsletter settings
          </MenuItem>
        </>
      )}
    </Popover>
  )
}

function MenuUser({ onNavigate }: { onNavigate?: () => void }) {
  const { boot, session, account, refresh } = useSession()
  const navigate = useNavigate()
  const [theme, setTheme] = useTheme()
  const [themeOpen, setThemeOpen] = useState(false)

  const themes: { id: Theme; label: string; icon: ReactNode }[] = [
    { id: 'light', label: 'Light', icon: <Sun /> },
    { id: 'dark', label: 'Dark', icon: <Moon /> },
    { id: 'system', label: 'System', icon: <Monitor /> },
  ]

  const signOut = async () => {
    await api.post('/auth/signout')
    refresh()
  }

  const switchAccount = async (accountId: string) => {
    await api.post('/auth/account', { accountId })
    window.location.assign('/')
  }

  const statusTone = boot.cloud ? 'bg-emerald-500' : 'bg-emerald-500'
  const statusText = boot.cloud ? account?.name || 'Cloud' : 'Self-hosted'

  return (
    <Popover
      align="start"
      side="top"
      width={236}
      trigger={({ ref, ...props }) => (
        <button
          ref={ref}
          type="button"
          {...props}
          aria-label="Account menu"
          className="flex w-full items-center gap-2.5 overflow-hidden rounded-lg p-1.5 text-left outline-none transition-colors duration-150 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <AvatarContact email={session.user.email} name={session.user.name || session.user.email} size={32} />
          <span className="sidebar-label min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{session.user.name || session.user.email}</span>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cx('size-1.5 shrink-0 rounded-full', statusTone)} aria-hidden />
              <span className="truncate">{statusText}</span>
            </span>
          </span>
          <ChevronsUpDown className="sidebar-label size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium text-foreground">{session.user.name || session.user.email}</p>
            <p className="truncate text-xs text-muted-foreground">{session.user.email}</p>
          </div>
          <MenuDivider />
          <MenuItem
            icon={<User />}
            onSelect={() => {
              close()
              onNavigate?.()
              navigate('/settings/account')
            }}
          >
            Account
          </MenuItem>
          {boot.cloud && (
            <MenuItem
              icon={<CreditCard />}
              onSelect={() => {
                close()
                onNavigate?.()
                navigate('/settings/billing')
              }}
            >
              Billing
            </MenuItem>
          )}
          <MenuItem
            icon={<CircleHelp />}
            onSelect={() => {
              close()
              onNavigate?.()
              navigate('/help')
            }}
          >
            Help
          </MenuItem>
          {session.accounts.length > 1 && (
            <>
              <MenuDivider />
              <MenuLabel>Accounts</MenuLabel>
              {session.accounts.map((a) => (
                <MenuItem key={a.id} checked={a.id === account?.id} icon={a.id === account?.id ? <Check /> : undefined} onSelect={() => void switchAccount(a.id)}>
                  {a.name}
                </MenuItem>
              ))}
            </>
          )}
          <MenuDivider />
          <MenuItem
            icon={theme === 'dark' ? <Moon /> : theme === 'light' ? <Sun /> : <Monitor />}
            hint={theme === 'system' ? 'System' : theme === 'dark' ? 'Dark' : 'Light'}
            onSelect={() => setThemeOpen((o) => !o)}
          >
            Theme
          </MenuItem>
          {themeOpen && (
            <div className="my-1 ml-2 border-l border-border/60 pl-1.5">
              {themes.map((t) => (
                <MenuItem
                  key={t.id}
                  icon={t.icon}
                  checked={theme === t.id}
                  onSelect={() => {
                    setTheme(t.id)
                    setThemeOpen(false)
                  }}
                >
                  {t.label}
                </MenuItem>
              ))}
            </div>
          )}
          <MenuDivider />
          <MenuItem icon={<LogOut />} onSelect={() => void signOut()}>
            Sign out
          </MenuItem>
        </>
      )}
    </Popover>
  )
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { session } = useSession()
  const isOwner = useIsOwner()

  const newsletterLinks: NavItemDef[] = [
    { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/campaigns', label: 'Campaigns', icon: Mail },
    { to: '/automations', label: 'Automations', icon: Workflow },
    { to: '/contacts', label: 'Contacts', icon: Users },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  const accountLinks: NavItemDef[] = [
    ...(isOwner ? [{ to: '/domains', label: 'Domains', icon: Globe }] : []),
    ...(isOwner ? [{ to: '/api-keys', label: 'API keys', icon: KeyRound }] : []),
    { to: '/docs', label: 'Docs', icon: BookOpen },
    ...(session.user.isInstallAdmin ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ]

  return (
    <nav className="flex min-h-0 flex-1 flex-col gap-3" aria-label="Main">
      <ul className="flex flex-col gap-0.5">
        {newsletterLinks.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} end={item.end} onClick={onNavigate} className={({ isActive }) => navLinkClass(isActive)}>
              <item.icon className="size-4 shrink-0 transition-[translate] duration-250 ease-drawer motion-reduce:transition-none sidebar-folded:translate-x-1" aria-hidden />
              <span className="sidebar-label">{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>

      <ul className="flex flex-col gap-0.5 border-t border-border/60 pt-3">
        {accountLinks.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} onClick={onNavigate} className={({ isActive }) => navLinkClass(isActive)}>
              <item.icon className="size-4 shrink-0 transition-[translate] duration-250 ease-drawer motion-reduce:transition-none sidebar-folded:translate-x-1" aria-hidden />
              <span className="sidebar-label">{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>

      <div className="border-t border-border/60 pt-3">
        <NotificationsBell variant="sidebar" />
      </div>
    </nav>
  )
}

function DesktopSidebar({ autoCollapse, routeKey }: { autoCollapse: boolean; routeKey: string }) {
  const [savedCollapsed, setSavedCollapsed] = useState(() => readLocal(SIDEBAR_KEY) === '1')
  const [expandedRoute, setExpandedRoute] = useState<string | null>(null)
  const [isPeeking, setIsPeeking] = useState(false)
  const asideRef = useRef<HTMLElement>(null)
  const peekTimer = useRef<number>(0)

  const expandedInAuto = autoCollapse && expandedRoute === routeKey
  const isCollapsed = autoCollapse ? !expandedInAuto : savedCollapsed
  const isFolded = isCollapsed && !isPeeking
  const isOverPage = isCollapsed && isPeeking

  useEffect(() => () => window.clearTimeout(peekTimer.current), [])

  useEffect(() => {
    if (!isPeeking) return
    let leaveTimer = 0
    const onMove = (e: PointerEvent) => {
      const aside = asideRef.current
      if (aside?.contains(e.target as Node)) {
        window.clearTimeout(leaveTimer)
        leaveTimer = 0
      } else if (!leaveTimer) {
        leaveTimer = window.setTimeout(() => setIsPeeking(false), PEEK_LEAVE_MS)
      }
    }
    document.addEventListener('pointermove', onMove)
    return () => {
      document.removeEventListener('pointermove', onMove)
      window.clearTimeout(leaveTimer)
    }
  }, [isPeeking])

  const toggle = () => {
    window.clearTimeout(peekTimer.current)
    setIsPeeking(false)
    if (autoCollapse) {
      setExpandedRoute(expandedInAuto ? null : routeKey)
    } else {
      const next = !savedCollapsed
      setSavedCollapsed(next)
      writeLocal(SIDEBAR_KEY, next ? '1' : '0')
    }
  }

  const ToggleIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose
  const toggleLabel = isCollapsed ? 'Keep sidebar open' : 'Collapse sidebar'

  return (
    <aside
      ref={asideRef}
      data-sidebar=""
      data-sidebar-collapsed={isCollapsed ? '' : undefined}
      data-sidebar-folded={isFolded ? '' : undefined}
      data-sidebar-peek={isOverPage ? '' : undefined}
      data-sidebar-expanded={autoCollapse && expandedInAuto ? '' : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse' || !isFolded) return
        window.clearTimeout(peekTimer.current)
        peekTimer.current = window.setTimeout(() => setIsPeeking(true), PEEK_ENTER_MS)
      }}
      onPointerLeave={() => {
        if (!isPeeking) window.clearTimeout(peekTimer.current)
      }}
      className="sticky top-(--plan-bar-height) z-40 hidden h-[calc(100dvh-var(--plan-bar-height))] w-(--sidebar-width) shrink-0 transition-[width] duration-250 ease-drawer motion-reduce:transition-none md:block"
    >
      <div
        className={cx(
          'absolute inset-y-0 left-0 flex w-60 flex-col border-r border-border/60 bg-background pb-4 transition-[width,box-shadow] duration-250 ease-drawer motion-reduce:transition-none sidebar-folded:w-(--sidebar-width)',
          isOverPage && 'shadow-[8px_0_32px_-12px_rgb(0_0_0/0.18)]',
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-3 pt-4">
          <div className="relative mb-4 flex h-9 shrink-0 items-center">
            <NavLink to="/" aria-label="MailCorgi home" className="flex h-9 min-w-0 items-center gap-2 rounded-lg px-2.5 text-foreground">
              <Logo size={22} />
              <span className="sidebar-label text-[15px] font-semibold tracking-tight">MailCorgi</span>
            </NavLink>
            <button
              type="button"
              onClick={toggle}
              aria-label={toggleLabel}
              title={toggleLabel}
              className="sidebar-label ml-auto grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ToggleIcon key={toggleLabel} className="animate-icon-in size-4" aria-hidden />
            </button>
          </div>
          <div className="mb-5">
            <NewsletterSwitcher />
          </div>
          <SidebarNav />
        </div>
        <div className="shrink-0 px-3 pt-4">
          <MenuUser />
        </div>
      </div>
    </aside>
  )
}

export function Shell() {
  const [planLimit, setPlanLimit] = useState(false)
  const [writeLimit, setWriteLimit] = useState(false)
  const { boot } = useSession()
  const { pathname } = useLocation()

  const isCanvasRoute = /^\/automations\/[^/]+/.test(pathname)
  const isEditorRoute = /^\/campaigns\/[^/]+/.test(pathname)
  const autoCollapse = isCanvasRoute || isEditorRoute

  useEffect(() => {
    const show = () => setPlanLimit(true)
    const showWrites = () => setWriteLimit(true)
    window.addEventListener('mc:plan-limit', show)
    window.addEventListener('mc:storage-write-limit', showWrites)
    return () => {
      window.removeEventListener('mc:plan-limit', show)
      window.removeEventListener('mc:storage-write-limit', showWrites)
    }
  }, [])

  const [drawer, setDrawer] = useState(false)
  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawer])

  return (
    <div className="flex min-h-full bg-background text-foreground">
      <DesktopSidebar autoCollapse={autoCollapse} routeKey={pathname} />

      {drawer && (
        <div className="animate-fade fixed inset-0 z-50 bg-black/20 backdrop-blur-[2px] md:hidden" onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
          <div role="dialog" aria-modal="true" aria-label="Menu" className="animate-pop flex h-full w-64 flex-col border-r border-border/60 bg-background pb-4 shadow-xl">
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-4">
              <div className="mb-4 flex h-9 items-center justify-between px-2">
                <NavLink to="/" onClick={() => setDrawer(false)} className="flex items-center gap-2">
                  <Logo size={22} />
                  <span className="text-[15px] font-semibold tracking-tight">MailCorgi</span>
                </NavLink>
                <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
                  <X className="size-4" />
                </button>
              </div>
              <div className="mb-5">
                <NewsletterSwitcher onNavigate={() => setDrawer(false)} />
              </div>
              <SidebarNav onNavigate={() => setDrawer(false)} />
            </div>
            <div className="shrink-0 px-3 pt-4">
              <MenuUser onNavigate={() => setDrawer(false)} />
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border/60 bg-background/80 px-3 backdrop-blur-md md:hidden">
          <button
            type="button"
            onClick={() => setDrawer((d) => !d)}
            aria-label={drawer ? 'Close menu' : 'Open menu'}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {drawer ? <X className="size-4" /> : <MenuIcon className="size-4" />}
          </button>
          <Link to="/" className="flex items-center gap-1.5">
            <Logo size={22} />
          </Link>
          <span className="text-muted-foreground/40" aria-hidden>/</span>
          <NewsletterSwitcher compact />
          <div className="ml-auto">
            <NotificationsBell variant="header" />
          </div>
        </header>

        <main className="min-h-0 flex-1">
          {writeLimit && (
            <div className="mx-auto max-w-6xl px-4 pt-4 md:px-10">
              <Banner kind="danger">
                Cloudflare&apos;s free plan allows 100,000 database writes a day and this account has used them. You can still read everything. Saving, sending and signups resume at 00:00 UTC, or now if you upgrade to Workers Paid.
              </Banner>
            </div>
          )}
          {boot.cloud && planLimit && (
            <div className="mx-auto max-w-6xl px-4 pt-4 md:px-10">
              <Banner
                kind="warn"
                action={
                  <button type="button" onClick={() => setPlanLimit(false)} aria-label="Dismiss plan limit" className="text-sm font-medium opacity-70 hover:opacity-100">
                    ×
                  </button>
                }
              >
                Your account has reached a plan limit.{' '}
                <Link className="underline" to="/settings/billing">
                  View plans and usage
                </Link>
              </Banner>
            </div>
          )}
          <div className={cx('mx-auto w-full', isCanvasRoute ? 'h-full' : 'max-w-6xl px-4 py-6 md:px-10 md:py-10')}>
            <ErrorBoundary>
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {!isCanvasRoute && !isEditorRoute && <PanelGetStarted />}
    </div>
  )
}
