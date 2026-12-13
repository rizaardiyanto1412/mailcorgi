import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, ChevronLeft, CircleAlert, CircleCheck, LoaderCircle, Lock, X } from 'lucide-react'

export const cx = (...args: (string | false | null | undefined)[]) => args.filter(Boolean).join(' ')

// ---------------------------------------------------------------------------------------------
// Buttons (MailCheap 1:1 styling)
// ---------------------------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'xs' | 'sm' | 'md' | 'lg'
  loading?: boolean
  icon?: ReactNode
}
const BUTTON: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/85 shadow-xs',
  secondary: 'bg-background text-foreground border border-border hover:bg-muted dark:bg-input/30 dark:border-input dark:hover:bg-input/50',
  ghost: 'text-foreground hover:bg-muted',
  danger: 'bg-destructive/10 text-destructive hover:bg-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30',
}
const SIZE = {
  xs: 'h-6 px-2 text-xs gap-1 rounded-md',
  sm: 'h-7 px-2.5 text-[13px] gap-1.5 rounded-lg',
  md: 'h-9 px-3 text-sm gap-1.5 rounded-lg',
  lg: 'h-10 px-4 text-sm gap-2 rounded-lg',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'secondary', size = 'md', loading, icon, className, children, disabled, type = 'button', ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,scale] duration-150 select-none outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&>svg]:size-4',
        BUTTON[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
})

/** A link that looks like a Button. `to` routes inside the app; `href` leaves it (new tab). */
export function LinkButton({ to, href, variant = 'secondary', size = 'md', icon, className, onClick, children }: { to?: string; href?: string; variant?: ButtonVariant; size?: 'xs' | 'sm' | 'md' | 'lg'; icon?: ReactNode; className?: string; onClick?: () => void; children: ReactNode }) {
  const classes = cx(
    'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,scale] duration-150 select-none outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] [&>svg]:size-4',
    BUTTON[variant],
    SIZE[size],
    className,
  )
  if (href) return <a href={href} target="_blank" rel="noreferrer" onClick={onClick} className={classes}>{icon}{children}</a>
  return <Link to={to ?? '/'} onClick={onClick} className={classes}>{icon}{children}</Link>
}

/** A button that opens the file picker. The native file input looks different in every browser and theme. */
export function FileButton({ accept, onFile, disabled, label = 'Choose a file', fileName, id }: { accept: string; onFile: (file: File) => void; disabled?: boolean; label?: string; fileName?: string; id?: string }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="flex min-w-0 items-center gap-3">
      <input ref={input} id={id} type="file" accept={accept} className="sr-only" tabIndex={-1} disabled={disabled} onChange={(e) => { const file = e.target.files?.[0]; if (file) onFile(file); e.target.value = '' }} />
      <Button disabled={disabled} onClick={() => input.current?.click()}>{label}</Button>
      {fileName && <span className="truncate text-[13px] text-muted-foreground">{fileName}</span>}
    </div>
  )
}

/** The one way back to a parent list, above a detail page's header. */
export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted-foreground transition-colors hover:text-foreground [&>svg]:size-4">
    <ArrowLeft aria-hidden />
    {children}
  </Link>
)

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  active?: boolean
  size?: 'xs' | 'sm' | 'md'
}
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ label, active, size = 'md', className, children, type = 'button', ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-[color,background-color,scale] duration-150 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.95] disabled:opacity-40 [&>svg]:size-4',
        size === 'xs' ? 'size-6' : size === 'sm' ? 'size-7' : 'size-8',
        active && 'bg-muted text-foreground',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
})

// ---------------------------------------------------------------------------------------------
// Form controls (MailCheap 1:1 styling)
// ---------------------------------------------------------------------------------------------

const CONTROL =
  'w-full rounded-lg border border-input bg-transparent px-2.5 text-base md:text-sm text-foreground placeholder:text-muted-foreground transition-[color,border-color,box-shadow] outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 disabled:bg-muted/50 disabled:text-muted-foreground dark:bg-input/30'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(CONTROL, 'h-9', className)} {...rest} />
})
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx(CONTROL, 'min-h-20 py-2 leading-relaxed', className)} {...rest} />
})
const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2371717a' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx(CONTROL, 'h-9 appearance-none bg-[length:16px] bg-[right_8px_center] bg-no-repeat pr-8', className)} style={{ backgroundImage: CHEVRON }} {...rest}>
      {children}
    </select>
  )
})

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string | null; children: (id: string) => ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children(id)}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (value: boolean) => void; label?: string; description?: ReactNode; disabled?: boolean }) {
  const id = useId()
  const button = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-input',
      )}
    >
      <span className={cx('pointer-events-none block size-4 rounded-full bg-background shadow-sm transition-transform', checked ? 'translate-x-4' : 'translate-x-0')} />
    </button>
  )
  if (!label) return button
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5">{button}</div>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        {description && <span className="block text-xs text-muted-foreground">{description}</span>}
      </label>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Small display pieces
// ---------------------------------------------------------------------------------------------

export function hueFor(seed: string): number {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360
  return Math.abs(h)
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?'

export function Avatar({ name, size = 28, className }: { name: string; size?: number; className?: string }) {
  const hue = hueFor(name.toLowerCase())
  return (
    <span
      aria-hidden
      className={cx('relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-white uppercase select-none outline -outline-offset-1 outline-black/5 dark:outline-white/10', className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.42)),
        backgroundImage: `linear-gradient(135deg, oklch(0.78 0.11 ${hue}), oklch(0.62 0.14 ${hue + 40}))`,
      }}
    >
      {name.trim()[0]?.toUpperCase() || '?'}
    </span>
  )
}

export const Spinner = ({ className }: { className?: string }) => <LoaderCircle className={cx('size-4 animate-spin text-muted-foreground', className)} aria-label="Loading" />

const BADGE: Record<string, string> = {
  neutral: 'bg-secondary text-secondary-foreground',
  ok: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
  warn: 'bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
  danger: 'bg-destructive/10 text-destructive dark:bg-destructive/20',
  accent: 'bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400',
}
export const Badge = ({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'ok' | 'warn' | 'danger' | 'accent'; children: ReactNode; className?: string }) => (
  <span className={cx('inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap', BADGE[tone], className)}>{children}</span>
)

export function EmptyState({ icon, title, body, action, plain }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode; plain?: boolean }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-16 text-center', !plain && 'rounded-xl bg-card shadow-border')}>
      {icon && <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground [&>svg]:size-5">{icon}</div>}
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      {body && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Banner({ kind = 'info', children, action }: { kind?: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode; action?: ReactNode }) {
  const style = {
    info: 'bg-muted text-foreground',
    warn: 'bg-amber-500/10 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300',
    danger: 'bg-destructive/10 text-destructive dark:bg-destructive/20',
    ok: 'bg-emerald-500/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  }[kind]
  const Icon = kind === 'ok' ? CircleCheck : CircleAlert
  return (
    <div role={kind === 'danger' ? 'alert' : 'status'} className={cx('flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm', style)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-md bg-muted', className)} aria-hidden />
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-border/60">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
            value === t.id ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function Table({ head, children, className }: { head: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-x-auto rounded-xl bg-card shadow-border', className)}>
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border/60 text-xs font-medium text-muted-foreground [&_th]:h-10 [&_th]:px-4 [&_th]:align-middle">{head}</thead>
        <tbody className="divide-y divide-border/50 [&_td]:px-4 [&_td]:py-3 [&_tr]:transition-colors [&_tr:hover]:bg-muted/40">{children}</tbody>
      </table>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Popover and menu (MailCheap 1:1 styling)
// ---------------------------------------------------------------------------------------------

interface PopoverProps {
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu' | 'dialog'; ref: RefObject<any> }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'start' | 'end'
  side?: 'bottom' | 'top'
  width?: number
  role?: 'menu' | 'dialog'
}

export function Popover({ trigger, children, align = 'start', side = 'bottom', width, role = 'menu' }: PopoverProps) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLElement | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const a = anchor.current?.getBoundingClientRect()
      const p = panel.current?.getBoundingClientRect()
      if (!a || !p) return
      const gap = 6
      let top = side === 'bottom' ? a.bottom + gap : a.top - p.height - gap
      if (side === 'bottom' && top + p.height > window.innerHeight - 8 && a.top - p.height - gap > 8) top = a.top - p.height - gap
      if (side === 'top' && top < 8) top = a.bottom + gap
      let left = align === 'start' ? a.left : a.right - p.width
      left = Math.min(Math.max(8, left), window.innerWidth - p.width - 8)
      setPos({ top: Math.max(8, top), left })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, align, side])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        anchor.current?.focus()
        return
      }
      if (role !== 'menu') return
      const items = [...(panel.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)') ?? [])]
      const at = items.indexOf(document.activeElement as HTMLElement)
      if (e.key === 'Tab') {
        setOpen(false)
        if (at >= 0) anchor.current?.focus()
        return
      }
      const next = e.key === 'ArrowDown' ? (at + 1) % items.length : e.key === 'ArrowUp' ? (at <= 0 ? items.length - 1 : at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1
      if (next < 0 || !items.length) return
      e.preventDefault()
      items[next]!.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open, role])
  const placed = pos !== null
  useEffect(() => {
    if (open && placed && role === 'menu' && !panel.current?.contains(document.activeElement)) panel.current?.querySelector<HTMLElement>('[role=menuitem]:not(:disabled)')?.focus()
  }, [open, placed, role])

  const handBack = (e: { target: EventTarget }) => {
    if (role === 'menu' && e.target instanceof Element && e.target.closest('[role=menuitem]') && panel.current?.contains(document.activeElement)) anchor.current?.focus()
  }

  return (
    <>
      {trigger({ onClick: () => setOpen(!open), 'aria-expanded': open, 'aria-haspopup': role, ref: anchor })}
      {open &&
        createPortal(
          <div
            ref={panel}
            role={role}
            onClickCapture={handBack}
            className="animate-pop fixed z-50 max-h-[min(480px,calc(100vh-16px))] overflow-y-auto rounded-xl bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width, minWidth: 180, visibility: pos && open ? 'visible' : 'hidden' }}
          >
            {children(() => setOpen(false))}
          </div>,
          document.body,
        )}
    </>
  )
}

export function MenuItem({ icon, children, onSelect, danger, checked, hint, disabled }: { icon?: ReactNode; children: ReactNode; onSelect: () => void; danger?: boolean; checked?: boolean; hint?: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      className={cx(
        'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm transition-colors outline-none focus:bg-muted disabled:opacity-50 [&>svg]:size-4 [&>svg]:shrink-0',
        danger ? 'text-destructive hover:bg-destructive/10' : 'text-foreground hover:bg-muted [&>svg]:text-muted-foreground',
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      {checked && <Check className="size-4 text-foreground" aria-label="Selected" />}
    </button>
  )
}
export const MenuLabel = ({ children }: { children: ReactNode }) => <div className="px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">{children}</div>
export const MenuDivider = () => <div className="-mx-1 my-1 h-px bg-border/60" role="separator" />

// ---------------------------------------------------------------------------------------------
// Modal (MailCheap Dialog 1:1 styling: centered, backdrop-blur-xs, ring-1, tinted footer)
// ---------------------------------------------------------------------------------------------

export function Modal({ open, onClose, title, description, children, footer, width = 460 }: { open: boolean; onClose: () => void; title: string; description?: ReactNode; children?: ReactNode; footer?: ReactNode; width?: number }) {
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const first = panel.current?.querySelector<HTMLElement>('[autofocus], input, textarea, select')
    ;(first ?? panel.current)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
      if (e.key === 'Tab' && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null)
        if (!items.length) return
        const first = items[0]!
        const last = items.at(-1)!
        const inside = panel.current.contains(document.activeElement)
        if (e.shiftKey && (!inside || document.activeElement === first)) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  if (!open) return null
  return createPortal(
    <div className="animate-fade fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/15 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="animate-pop w-full overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-xl ring-1 ring-foreground/10 outline-none"
        style={{ maxWidth: width }}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
          </div>
          <IconButton label="Close" size="sm" onClick={onClose} className="-mt-1 -mr-1.5">
            <X />
          </IconButton>
        </div>
        {children && <div className="max-h-[75vh] overflow-y-auto px-5 pb-5">{children}</div>}
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 bg-muted/40 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// ---------------------------------------------------------------------------------------------
// Toasts and confirm dialogs (MailCheap .toast pill style)
// ---------------------------------------------------------------------------------------------

interface Toast {
  id: number
  message: string
  kind: 'ok' | 'error'
}
interface ConfirmOptions {
  title: string
  body?: ReactNode
  confirmLabel: string
  danger?: boolean
}
interface Feedback {
  toast: (message: string, options?: { kind?: 'ok' | 'error' }) => void
  confirm: (options: ConfirmOptions) => Promise<boolean>
}
const FeedbackContext = createContext<Feedback>({ toast: () => {}, confirm: async () => false })
export const useFeedback = () => useContext(FeedbackContext)

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null)
  const nextId = useRef(1)
  const toast = useCallback<Feedback['toast']>((message, options) => {
    const id = nextId.current++
    setToasts((list) => [...list.slice(-2), { id, message, kind: options?.kind ?? 'ok' }])
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), options?.kind === 'error' ? 7000 : 4000)
  }, [])
  const confirm = useCallback<Feedback['confirm']>((options) => new Promise((resolve) => setPending({ ...options, resolve })), [])
  const answer = (ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }
  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}
      <Modal
        open={!!pending}
        onClose={() => answer(false)}
        title={pending?.title ?? ''}
        description={pending?.body}
        width={400}
        footer={
          <>
            <Button onClick={() => answer(false)}>Cancel</Button>
            <Button variant={pending?.danger ? 'danger' : 'primary'} onClick={() => answer(true)} autoFocus>
              {pending?.confirmLabel}
            </Button>
          </>
        }
      />
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4" style={{ top: 'calc(var(--plan-bar-height) + 1rem)' }} aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className="toast animate-toast pointer-events-auto flex max-w-md items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium">
              {t.kind === 'error' ? <CircleAlert className="size-4 shrink-0 text-destructive" aria-hidden /> : <CircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />}
              <span>{t.message}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </FeedbackContext.Provider>
  )
}

// ---------------------------------------------------------------------------------------------
// HeaderPage (MailCheap 1:1 styling: text-2xl, parent breadcrumb, back chevron, meta, animate-enter)
// ---------------------------------------------------------------------------------------------

export function PageHeader({
  title,
  description,
  action,
  parent,
  backTo,
  meta,
}: {
  title: string
  description?: ReactNode
  action?: ReactNode
  parent?: { label: string; to: string }
  backTo?: string
  meta?: ReactNode
}) {
  const backHref = backTo ?? parent?.to
  return (
    <div className="animate-enter mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {backHref && (
          <Link
            to={backHref}
            aria-label={parent ? `Back to ${parent.label}` : 'Back'}
            className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Link>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {parent && (
              <>
                <Link to={parent.to} className="text-2xl font-semibold tracking-tight text-muted-foreground transition-colors hover:text-foreground">
                  {parent.label}
                </Link>
                <span aria-hidden className="text-2xl font-light text-muted-foreground/40">/</span>
              </>
            )}
            <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
            {meta}
          </div>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}

export function Card({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <div style={style} className={cx('rounded-xl bg-card shadow-border', className)}>{children}</div>
}

/** Shown in place of a page or section the signed-in user's role cannot use. */
export function NoAccess({ title, body }: { title: string; body: ReactNode }) {
  return <EmptyState icon={<Lock />} title={title} body={body} />
}

/** A labelled bar for a value against a limit. Native <progress> ignores the theme in most browsers. */
export function Meter({ value, max, label, tone = 'accent' }: { value: number; max: number; label: string; tone?: 'accent' | 'ok' | 'warn' | 'danger' }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  const fill = { accent: 'bg-foreground', ok: 'bg-emerald-500', warn: 'bg-amber-500', danger: 'bg-destructive' }[tone]
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div className={cx('h-full rounded-full transition-[width] duration-300', fill)} style={{ width: `${pct}%` }} />
    </div>
  )
}

type Tone = 'neutral' | 'ok' | 'warn' | 'danger' | 'accent'
const STATUS: Record<string, [string, Tone]> = {
  draft: ['Draft', 'neutral'],
  scheduled: ['Scheduled', 'accent'],
  sending: ['Sending', 'accent'],
  paused: ['Paused', 'warn'],
  sent: ['Sent', 'ok'],
  canceled: ['Canceled', 'neutral'],
  subscribed: ['Active', 'ok'],
  unconfirmed: ['Pending', 'warn'],
  unsubscribed: ['Unsubscribed', 'neutral'],
  bounced: ['Bounced', 'danger'],
  complained: ['Complained', 'danger'],
  cleaned: ['Dormant', 'neutral'],
  dormant: ['Dormant', 'neutral'],
  uploading: ['Uploading', 'accent'],
  queued: ['Queued', 'accent'],
  processing: ['Processing', 'accent'],
  completed: ['Completed', 'ok'],
  stalled: ['Stalled', 'warn'],
  failed: ['Failed', 'danger'],
  pending: ['Pending', 'warn'],
  verified: ['Verified', 'ok'],
  suspended: ['Suspended', 'danger'],
  active: ['On', 'ok'],
  archived: ['Archived', 'neutral'],
  blocked: ['Blocked', 'danger'],
  owner: ['Owner', 'neutral'],
  admin: ['Admin', 'neutral'],
  member: ['Member', 'neutral'],
  delivered: ['Delivered', 'ok'],
  opened: ['Opened', 'ok'],
  clicked: ['Clicked', 'ok'],
  skipped: ['Skipped', 'neutral'],
  unknown: ['Unknown', 'neutral'],
}
/** Sentence-case label for a status value from the server. */
export const statusLabel = (status: string) => STATUS[status]?.[0] ?? (status ? status[0]!.toUpperCase() + status.slice(1).replace(/_/g, ' ') : '')
const SOURCES: Record<string, string> = { manual: 'Added by hand', signup: 'Signup form', api: 'API', test: 'Test' }
/** Readable name for a contact source such as `import:mailchimp`. */
export const sourceLabel = (source: string) => SOURCES[source] ?? (source.startsWith('import:') ? `Import · ${source.slice(7)}` : source)

/** One badge style for every status in the app: campaigns, contacts, imports, domains and roles. */
export const StatusBadge = ({ status, className }: { status: string; className?: string }) => (
  <Badge tone={STATUS[status]?.[1] ?? 'neutral'} className={className}>
    {statusLabel(status)}
  </Badge>
)

export const Logo = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className="shrink-0">
    <rect width="28" height="28" rx="7" className="fill-foreground" />
    <path d="M7.5 14.5L20.5 8.5L15.5 21L13.5 15.5L7.5 14.5Z" className="fill-background" />
  </svg>
)
