import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Bell,
  Brush,
  CreditCard,
  FormInput,
  Globe,
  KeyRound,
  Mail,
  PenTool,
  ShieldBan,
  Sparkles,
  Tags,
  User,
  Users,
} from 'lucide-react'
import { cx, PageHeader } from '../ui/index.tsx'
import { AvatarNewsletter, CardSettingsSection } from '../ui/mailcheap.tsx'
import { settingsNav } from './routes.tsx'
import { useDocumentTitle, useIsOwner, useRole, useSession } from '../lib/session.tsx'
import type { NavEntry } from './feature.ts'

/** Newsletter pages first, then account-wide pages. Entries not listed keep their feature order at the end. */
const ORDER = [
  '/settings/newsletter',
  '/settings/design',
  '/settings/authors',
  '/settings/forms',
  '/settings/contacts',
  '/settings/hygiene',
  '/settings/domains',
  '/settings/team',
  '/settings/suppressions',
  '/settings/api',
  '/settings/account',
  '/settings/billing',
]
const rank = (item: NavEntry) => (ORDER.includes(item.to) ? ORDER.indexOf(item.to) : ORDER.length)

export function useSettingsNav(): NavEntry[] {
  const { boot } = useSession()
  const role = useRole()
  const allowed = (item: NavEntry) => !item.role || role === 'owner' || (item.role === 'admin' && role === 'admin')
  const seen = new Set<string>()
  return settingsNav
    .filter((item) => (boot.cloud || item.to !== '/settings/billing') && allowed(item) && !seen.has(item.to) && seen.add(item.to))
    .sort((a, b) => rank(a) - rank(b))
}

/** MailCheap 1:1 Settings overview grid of CardSettingsSection cards. */
export function SettingsOverview() {
  useDocumentTitle('Settings')
  const { boot, current } = useSession()
  const isOwner = useIsOwner()
  const theme = (current?.theme ?? {}) as Record<string, string | undefined>
  const swatches = [theme.background || '#ffffff', theme.accent || '#111111', theme.text || '#18181b']

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description={current ? `Configure ${current.name} and your account.` : 'Configure your newsletter and account.'} />

      <div className="grid gap-3 sm:grid-cols-2">
        <CardSettingsSection
          to="/settings/newsletter"
          media={<AvatarNewsletter name={current?.name} imageUrl={current?.iconKey ? `/img/${current.iconKey}` : current?.logoKey ? `/img/${current.logoKey}` : null} size={40} />}
          label="General & sender"
          state={{ text: current ? `${current.name} · ${current.slug}` : 'Newsletter identity', tone: 'neutral' }}
          stagger={0}
        />
        <CardSettingsSection
          to="/settings/design"
          icon={Brush}
          label="Design"
          swatches={swatches}
          state={{ text: 'Colors, fonts and email layout', tone: 'neutral' }}
          stagger={1}
        />
        <CardSettingsSection
          to="/settings/forms"
          icon={FormInput}
          label="Signup forms"
          state={{ text: 'Embeds, hosted page and confirmation', tone: 'neutral' }}
          stagger={2}
        />
        <CardSettingsSection
          to="/website"
          icon={Globe}
          label="Website & archive"
          state={{ text: current?.slug ? `/${current.slug}` : 'Public archive and custom domain', tone: 'neutral' }}
          stagger={3}
        />
        <CardSettingsSection
          to="/settings/authors"
          icon={PenTool}
          label="Authors"
          state={{ text: 'Bylines shown on issues and web posts', tone: 'neutral' }}
          stagger={4}
        />
        <CardSettingsSection
          to="/settings/hygiene"
          icon={Sparkles}
          label="List cleanup"
          state={{ text: 'Dormant readers and last-chance emails', tone: 'neutral' }}
          stagger={5}
        />
        <CardSettingsSection
          to="/settings/contacts"
          icon={Tags}
          label="Tags & custom fields"
          state={{ text: 'Organize subscribers and merge tags', tone: 'neutral' }}
          stagger={6}
        />
        <CardSettingsSection
          to="/settings/team"
          icon={Users}
          label="Team"
          state={{ text: 'Invite collaborators and set roles', tone: 'neutral' }}
          stagger={7}
        />
        {isOwner && (
          <CardSettingsSection
            to="/domains"
            icon={Mail}
            label="Sending domains"
            state={{ text: 'SPF, DKIM and DMARC records', tone: 'neutral' }}
            stagger={8}
          />
        )}
        {isOwner && (
          <CardSettingsSection
            to="/settings/suppressions"
            icon={ShieldBan}
            label="Suppressions"
            state={{ text: 'Bounced, complained and blocked addresses', tone: 'neutral' }}
            stagger={9}
          />
        )}
        {isOwner && (
          <CardSettingsSection
            to="/api-keys"
            icon={KeyRound}
            label="API & MCP"
            state={{ text: 'Keys and AI agent connections', tone: 'neutral' }}
            stagger={10}
          />
        )}
        <CardSettingsSection
          to="/notifications"
          icon={Bell}
          label="Notifications"
          state={{ text: 'Campaign, import and domain alerts', tone: 'neutral' }}
          stagger={11}
        />
        <CardSettingsSection
          to="/settings/account"
          icon={User}
          label="Account"
          state={{ text: 'Profile, security and sessions', tone: 'neutral' }}
          stagger={12}
        />
        {boot.cloud && (
          <CardSettingsSection
            to="/settings/billing"
            icon={CreditCard}
            label="Billing"
            state={{ text: 'Plan, usage and invoices', tone: 'neutral' }}
            stagger={13}
          />
        )}
      </div>
    </div>
  )
}

export function SettingsLayout() {
  const nav = useSettingsNav()
  const strip = useRef<HTMLUListElement>(null)
  const { pathname } = useLocation()
  const isRoot = pathname === '/settings' || pathname === '/settings/'

  useEffect(() => {
    const list = strip.current
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!list || !active || list.scrollWidth <= list.clientWidth) return
    list.scrollLeft = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2
  }, [pathname])

  if (isRoot) {
    return <Outlet />
  }

  return (
    <div className="flex flex-col gap-6 md:flex-row md:gap-8">
      <nav className="shrink-0 md:w-48" aria-label="Settings">
        <NavLink to="/settings" end className="mb-2 hidden items-center gap-1 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground md:flex">
          ← All settings
        </NavLink>
        <ul ref={strip} className="relative -mx-1 flex gap-1 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0 md:pb-0">
          {nav.map((item) => (
            <li key={item.to} className="shrink-0">
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  cx(
                    'block rounded-lg px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                    isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  )
}
