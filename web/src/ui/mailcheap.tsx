import { useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronRight, CircleAlert, Copy, Globe } from 'lucide-react'
import { Button, cx, hueFor } from './index.tsx'

// ---------------------------------------------------------------------------------------------
// MailCheap 1:1 shared components
// ---------------------------------------------------------------------------------------------

const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com'])

export function rootDomainOf(emailOrUrl: string): string | null {
  const s = emailOrUrl.trim().toLowerCase()
  if (!s) return null
  if (s.includes('@')) {
    const dom = s.split('@').pop() ?? ''
    const parts = dom.split('.').filter(Boolean)
    return parts.length >= 2 ? parts.slice(-2).join('.') : dom || null
  }
  try {
    const host = new URL(s.includes('://') ? s : `https://${s}`).hostname.replace(/^www\./, '')
    return host || null
  } catch {
    return null
  }
}

/** MailCheap AvatarContact: layered OKLCH hue gradient initial + domain favicon (non-Gmail). */
export function AvatarContact({ email, name, size = 24, className }: { email: string; name?: string; size?: number; className?: string }) {
  const seed = (email || name || '?').trim().toLowerCase()
  const hue = hueFor(seed)
  const domain = email.includes('@') ? rootDomainOf(email) : null
  const [logoOk, setLogoOk] = useState(true)
  const initial = (name?.trim()[0] || email.trim()[0] || '?').toUpperCase()
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.42)),
        backgroundImage: `linear-gradient(135deg, oklch(0.78 0.11 ${hue}), oklch(0.62 0.14 ${hue + 40}))`,
      }}
      className={cx('relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-white uppercase select-none outline -outline-offset-1 outline-black/5 dark:outline-white/10', className)}
    >
      {initial}
      {domain && !GMAIL_DOMAINS.has(domain) && logoOk && (
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
          alt=""
          loading="lazy"
          onError={() => setLogoOk(false)}
          className="absolute inset-0 m-auto rounded-sm bg-white/90 object-contain p-0.5"
          style={{ width: Math.round(size * 0.62), height: Math.round(size * 0.62) }}
        />
      )}
    </span>
  )
}

/** MailCheap AvatarNewsletter: square rounded-[5px]/rounded-lg logo or muted initial. */
export function AvatarNewsletter({ name, imageUrl, size = 24, className }: { name?: string | null; imageUrl?: string | null; size?: number; className?: string }) {
  const radius = size >= 32 ? 'rounded-lg' : 'rounded-[5px]'
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={cx('shrink-0 object-cover outline -outline-offset-1 outline-foreground/10', radius, className)}
      />
    )
  }
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.45)) }}
      className={cx('inline-grid shrink-0 place-items-center bg-muted font-semibold text-muted-foreground select-none', radius, className)}
    >
      {name?.trim()[0]?.toUpperCase() || '?'}
    </span>
  )
}

/** MailCheap ImageFavicon: shows a domain's favicon with a Globe fallback. */
export function ImageFavicon({ domainOrUrl, size = 16, className }: { domainOrUrl?: string | null; size?: number; className?: string }) {
  const domain = domainOrUrl ? rootDomainOf(domainOrUrl) : null
  const [failed, setFailed] = useState(false)
  if (!domain || failed) return <Globe style={{ width: size, height: size }} className={cx('shrink-0 text-muted-foreground', className)} aria-hidden />
  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={cx('shrink-0 rounded-[3px] object-contain', className)}
    />
  )
}

const DOT_TONES = {
  good: 'bg-emerald-500',
  wait: 'bg-amber-500',
  bad: 'bg-red-500',
  none: 'bg-zinc-300 dark:bg-zinc-600',
}

/** MailCheap TextStatus: 1.5px tone dot + muted label. */
export function TextStatus({ label, tone = 'none', className }: { label: ReactNode; tone?: 'good' | 'wait' | 'bad' | 'none'; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 text-sm text-muted-foreground', className)}>
      <span aria-hidden className={cx('size-1.5 shrink-0 rounded-full', DOT_TONES[tone])} />
      <span>{label}</span>
    </span>
  )
}

const METHOD_TONES: Record<string, string> = {
  GET: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
  POST: 'bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400',
  PATCH: 'bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
  PUT: 'bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
  DELETE: 'bg-red-500/10 text-red-700 dark:bg-red-500/15 dark:text-red-400',
}

/** MailCheap BadgeMethod: colored HTTP method chip for API docs. */
export function BadgeMethod({ method }: { method: string }) {
  const m = method.toUpperCase()
  return (
    <span className={cx('inline-flex h-5 items-center rounded-md px-1.5 font-mono text-[11px] font-semibold tracking-wide', METHOD_TONES[m] ?? 'bg-muted text-muted-foreground')}>
      {m}
    </span>
  )
}

/** MailCheap ButtonCopy: copies text with animated checkmark feedback. */
export function ButtonCopy({ value, label = 'Copy', size = 'sm', className }: { value: string; label?: string; size?: 'xs' | 'sm' | 'md'; className?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {}
  }
  return (
    <Button size={size} variant="ghost" onClick={() => void copy()} className={className} aria-label={label}>
      {copied ? <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="size-3.5 text-muted-foreground" />}
      {label && <span>{copied ? 'Copied' : label}</span>}
    </Button>
  )
}

/** MailCheap CardSettings: rounded-xl bg-card shadow-border with h-12 header + divided rows. */
export function CardSettings({ title, action, children, className, stagger }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string; stagger?: number }) {
  return (
    <section
      style={stagger !== undefined ? ({ '--stagger': stagger } as React.CSSProperties) : undefined}
      className={cx('animate-enter overflow-hidden rounded-xl bg-card shadow-border', className)}
    >
      <div className="flex h-12 items-center justify-between gap-3 px-4">
        <h2 className="text-sm font-medium text-foreground">{title}</h2>
        {action}
      </div>
      <div className="divide-y divide-border/60 border-t border-border/60">{children}</div>
    </section>
  )
}

/** MailCheap Field row inside CardSettings: 2-column grid (9rem label | control). */
export function SettingsField({ label, hint, warning, children }: { label: ReactNode; hint?: ReactNode; warning?: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-2 px-4 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-start">
      <div className="text-sm text-muted-foreground sm:pt-2">{label}</div>
      <div className="min-w-0 space-y-1.5">
        {children}
        {hint && <p className={cx('text-xs', warning ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>{hint}</p>}
      </div>
    </div>
  )
}

/** MailCheap BarSave: sticky bottom floating bar when a form has unsaved edits. */
export function BarSave({ dirty, saving, onSave, onDiscard, label = 'Save changes' }: { dirty: boolean; saving?: boolean; onSave: () => void; onDiscard?: () => void; label?: string }) {
  if (!dirty) return null
  return (
    <div
      data-save-bar
      data-shown
      className="animate-enter fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl bg-popover py-2 pr-2 pl-4 shadow-float ring-1 ring-foreground/10"
    >
      <span className="text-sm font-medium text-foreground">Unsaved changes</span>
      <div className="flex items-center gap-1.5">
        {onDiscard && (
          <Button size="sm" variant="ghost" onClick={onDiscard} disabled={saving}>
            Discard
          </Button>
        )}
        <Button size="sm" variant="primary" onClick={onSave} loading={saving}>
          {label}
        </Button>
      </div>
    </div>
  )
}

/** MailCheap CardSettingsSection: settings overview grid tile. */
export function CardSettingsSection({
  to,
  icon: Icon,
  media,
  label,
  state,
  swatches,
  stagger = 0,
}: {
  to: string
  icon?: ComponentType<{ className?: string }>
  media?: ReactNode
  label: string
  state: { text: string; tone?: 'on' | 'off' | 'warning' | 'neutral' }
  swatches?: string[]
  stagger?: number
}) {
  return (
    <Link
      to={to}
      style={{ '--stagger': stagger } as React.CSSProperties}
      className="animate-enter group flex h-full items-center gap-3.5 rounded-xl bg-card p-4 shadow-border outline-none transition-[box-shadow,scale] duration-150 ease-out hover:shadow-border-hover focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.99]"
    >
      {media ?? (
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-foreground/75">
          {Icon && <Icon className="size-[18px]" aria-hidden />}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className={cx('flex min-w-0 items-center gap-1.5 text-sm', state.tone === 'warning' ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
          {state.tone === 'warning' && <CircleAlert className="size-3.5 shrink-0" aria-hidden />}
          {(state.tone === 'on' || state.tone === 'off') && (
            <span aria-hidden className={cx('size-1.5 shrink-0 rounded-full', state.tone === 'on' ? 'bg-emerald-500' : 'bg-muted-foreground/40')} />
          )}
          {swatches && (
            <span aria-hidden className="flex shrink-0 -space-x-1">
              {swatches.map((color, i) => (
                <span key={i} style={{ backgroundColor: color }} className="size-3.5 rounded-full shadow-[0_0_0_2px_var(--card),inset_0_0_0_1px_rgb(0_0_0/0.12)]" />
              ))}
            </span>
          )}
          <span className="truncate">{state.text}</span>
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-[translate,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
    </Link>
  )
}

/** MailCheap segmented control pill. */
export function SegmentToggle<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { id: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div className={cx('inline-flex items-center rounded-lg bg-muted p-0.5', className)}>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={cx(
            'rounded-md px-2.5 py-1 text-xs font-medium transition-all',
            value === opt.id ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

/** Compact number formatting matching MailCheap (e.g. 1,234 or 12.4k). */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '0'
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`
  return n.toLocaleString()
}

export function formatRelativeShort(ms: number): string {
  const diff = Math.max(0, Date.now() - ms)
  const min = Math.floor(diff / 60_000)
  if (min < 1) return 'now'
  if (min < 60) return `${min}m`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h`
  const d = Math.floor(hr / 24)
  if (d < 30) return `${d}d`
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

const DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'iclod.com': 'icloud.com',
  'icoud.com': 'icloud.com',
  'protonmial.com': 'protonmail.com',
}

/** Suggest a likely fix for common email domain typos ("Did you mean …?"). */
export function suggestEmailTypo(email: string): string | null {
  const trimmed = email.trim().toLowerCase()
  const at = trimmed.lastIndexOf('@')
  if (at <= 0) return null
  const domain = trimmed.slice(at + 1)
  const fix = DOMAIN_TYPOS[domain]
  return fix ? `${trimmed.slice(0, at + 1)}${fix}` : null
}
