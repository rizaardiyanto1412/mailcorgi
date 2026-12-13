import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, ChevronDown, Sparkles, X } from 'lucide-react'
import { useActionQuery } from '../lib/api.ts'
import { readLocal, useSession, writeLocal } from '../lib/session.tsx'
import { cx, LinkButton } from '../ui/index.tsx'

interface StepDef {
  id: string
  title: string
  description: string
  to: string
  actionLabel: string
  isDone: boolean
  isOptional?: boolean
}

/** MailCheap PanelGetStarted: floating bottom-right 6-step onboarding checklist per newsletter. */
export function PanelGetStarted() {
  const { current } = useSession()
  if (!current?.id) return null
  return <PanelGetStartedInner key={current.id} newsletterId={current.id} hasTheme={Boolean(current.theme)} />
}

function PanelGetStartedInner({ newsletterId, hasTheme }: { newsletterId: string; hasTheme: boolean }) {
  const dismissKey = `mc-get-started-dismissed:${newsletterId}`
  const [dismissed, setDismissed] = useState(() => readLocal(dismissKey) === '1')
  const [open, setOpen] = useState(false)
  const [openStep, setOpenStep] = useState<string | null>(null)

  const stats = useActionQuery('stats.overview', { newsletterId, range: '30' }, { staleTime: 60_000 })
  const campaigns = useActionQuery('campaigns.list', { newsletterId, limit: 1 }, { staleTime: 60_000 })
  const keys = useActionQuery('apikeys.list', {}, { staleTime: 60_000 })

  if (dismissed || stats.isPending || !stats.data) return null

  const checklist = stats.data.checklist
  const hasSubscribers = stats.data.subscribers > 0 || checklist.imported
  const hasDraft = (campaigns.data?.campaigns.length ?? 0) > 0 || checklist.campaign
  const hasApiKey = (keys.data?.keys.length ?? 0) > 0

  const steps: StepDef[] = [
    {
      id: 'design',
      title: 'Choose your design',
      description: 'Pick the look of your website and emails. You can change it anytime.',
      to: '/settings/design',
      actionLabel: 'Open design',
      isDone: hasTheme,
    },
    {
      id: 'subscribers',
      title: 'Add subscribers',
      description: 'Import a CSV, add people by hand, or embed a signup form on your site.',
      to: '/contacts',
      actionLabel: 'Go to contacts',
      isDone: hasSubscribers,
    },
    {
      id: 'write',
      title: 'Write your first issue',
      description: 'Draft an issue in the rich editor with merge tags, buttons and preview.',
      to: '/campaigns',
      actionLabel: 'Open campaigns',
      isDone: hasDraft,
    },
    {
      id: 'domain',
      title: 'Verify a sending domain',
      description: 'Send from your own domain with SPF, DKIM and DMARC records.',
      to: '/domains',
      actionLabel: 'Add domain',
      isDone: checklist.domain,
    },
    {
      id: 'send',
      title: 'Send your first issue',
      description: 'Review your checklist, send a test email, and send to your list.',
      to: '/campaigns',
      actionLabel: 'Go to campaigns',
      isDone: checklist.campaign,
    },
    {
      id: 'agent',
      title: 'Connect an AI agent',
      description: 'Manage your newsletter from Claude, ChatGPT or Cursor through MCP and REST.',
      to: '/api-keys',
      actionLabel: 'Open API keys',
      isDone: hasApiKey,
      isOptional: true,
    },
  ]

  const doneCount = steps.filter((s) => s.isDone).length
  const requiredDone = steps.filter((s) => !s.isOptional).every((s) => s.isDone)
  if (requiredDone && doneCount === steps.length) return null

  const activeId = openStep ?? steps.find((s) => !s.isDone && !s.isOptional)?.id ?? steps[0]!.id

  const dismiss = () => {
    writeLocal(dismissKey, '1')
    setDismissed(true)
  }

  if (!open) {
    return (
      <div className="fixed right-4 bottom-4 z-30 sm:right-6 sm:bottom-6">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="animate-enter flex h-10 items-center gap-2.5 rounded-full bg-card pr-3.5 pl-3 text-sm font-medium text-foreground shadow-float transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.98]"
        >
          <span className="grid size-5 place-items-center rounded-full bg-foreground text-background">
            <Sparkles className="size-3" aria-hidden />
          </span>
          <span>Get started</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {doneCount}/{steps.length}
          </span>
        </button>
      </div>
    )
  }

  return (
    <aside
      aria-labelledby="get-started-title"
      className="animate-pop fixed right-4 bottom-4 z-30 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-card shadow-float sm:right-6 sm:bottom-6"
    >
      <div className="relative px-4 pt-3.5 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="get-started-title" className="text-sm font-semibold tracking-tight text-foreground">
            Get started
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Minimize"
              className="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ChevronDown className="size-4" />
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss get started"
              className="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-3">
          <div role="progressbar" aria-label="Steps done" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount} className="flex flex-1 gap-1">
            {steps.map((s, i) => (
              <span key={s.id} className={cx('h-1.5 flex-1 rounded-full transition-colors duration-300', i < doneCount ? 'bg-foreground' : 'bg-foreground/10')} />
            ))}
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {doneCount} of {steps.length}
          </span>
        </div>
      </div>

      <ol className="max-h-[60vh] divide-y divide-border/50 overflow-y-auto border-t border-border/60">
        {steps.map((step, index) => {
          const isOpen = activeId === step.id
          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => setOpenStep(isOpen ? '' : step.id)}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-muted/40"
              >
                <span
                  className={cx(
                    'grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums',
                    step.isDone ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : isOpen ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground',
                  )}
                >
                  {step.isDone ? <Check className="size-3" /> : index + 1}
                </span>
                <span className={cx('min-w-0 flex-1 truncate text-sm font-medium', step.isDone && 'text-muted-foreground line-through')}>{step.title}</span>
                {step.isOptional && <span className="text-[11px] text-muted-foreground">Optional</span>}
              </button>
              {isOpen && (
                <div className="space-y-3 pr-4 pb-3.5 pl-11">
                  <p className="text-[13px] leading-relaxed text-muted-foreground">{step.description}</p>
                  <LinkButton to={step.to} size="sm" variant="primary" onClick={() => setOpen(false)}>
                    {step.actionLabel}
                    <ArrowRight className="size-3.5" aria-hidden />
                  </LinkButton>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <div className="flex items-center justify-between border-t border-border/60 bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
        <Link to="/help" onClick={() => setOpen(false)} className="hover:text-foreground hover:underline">
          Help center
        </Link>
        <button type="button" onClick={dismiss} className="hover:text-foreground hover:underline">
          Hide checklist
        </button>
      </div>
    </aside>
  )
}
