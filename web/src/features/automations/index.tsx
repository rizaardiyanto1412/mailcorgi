import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Clock,
  Flag,
  Mail,
  Pause,
  Play,
  Plus,
  Send,
  Tag,
  Trash2,
  UserPlus,
  Users,
  Workflow,
  X,
  Zap,
} from 'lucide-react'
import type { Feature } from '../../app/feature.ts'
import type { ActionOutput } from '../../../../server/registry.ts'
import { useAction, useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle, useSession } from '../../lib/session.tsx'
import { Banner, Button, cx, EmptyState, Field, IconButton, Input, LinkButton, Modal, PageHeader, Select, Skeleton, StatusBadge, Textarea, useFeedback } from '../../ui/index.tsx'
import { AvatarContact, TextStatus } from '../../ui/mailcheap.tsx'

type SequenceSummary = ActionOutput<'sequences.list'>['sequences'][number]
type SequenceDetail = ActionOutput<'sequences.get'>

function seqTone(status: string): 'good' | 'wait' | 'bad' | 'none' {
  if (status === 'active') return 'good'
  if (status === 'paused') return 'wait'
  if (status === 'archived') return 'none'
  return 'none'
}

function entrySummary(entry: SequenceSummary['entry']): string {
  if (entry.type === 'signup') return 'When someone subscribes'
  if (entry.type === 'tag') return 'When a tag is added'
  if (entry.type === 'segment') return 'When matching a segment'
  return 'Added manually or via API'
}

function AutomationsList() {
  useDocumentTitle('Automations')
  const { current, account } = useSession()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [entryType, setEntryType] = useState<'signup' | 'tag' | 'manual'>('signup')
  const [tagId, setTagId] = useState('')

  const list = useActionQuery('sequences.list', { newsletterId: current?.id ?? '' }, { enabled: !!current })
  const tags = useActionQuery('tags.list', { newsletterId: current?.id ?? '' }, { enabled: !!current && creating })
  const create = useAction('sequences.create', {
    invalidate: ['sequences.list'],
    onSuccess: (s) => {
      setCreating(false)
      setName('')
      navigate(`/automations/${s.id}`)
    },
  })

  if (!current) {
    return (
      <EmptyState
        icon={<Workflow />}
        title="Choose a newsletter"
        body="Create a newsletter before setting up automations."
        action={<LinkButton to="/welcome" variant="primary">Create newsletter</LinkButton>}
      />
    )
  }

  const canEdit = !!(account?.owner || account?.grants[current.id] === 'admin')

  const handleCreate = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const entry = entryType === 'tag' && tagId ? { type: 'tag' as const, tagId } : { type: entryType === 'tag' ? ('manual' as const) : entryType }
    create.mutate({ newsletterId: current.id, name: name.trim(), entry })
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Automations"
        action={
          canEdit ? (
            <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
              New automation
            </Button>
          ) : undefined
        }
      />

      {list.error && <Banner kind="danger">{list.error.message}</Banner>}

      {list.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      ) : !list.data?.sequences.length ? (
        <EmptyState
          icon={<Workflow />}
          title="Automate your emails"
          body="Send a welcome series when someone subscribes, or drip emails when a tag is added."
          action={
            canEdit ? (
              <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
                New automation
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {list.data.sequences.map((seq, idx) => (
            <Link
              key={seq.id}
              to={`/automations/${seq.id}`}
              style={{ '--stagger': idx } as React.CSSProperties}
              className="animate-enter group flex flex-col gap-3 rounded-xl bg-card p-4 shadow-border transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground/80">
                    <Workflow className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{seq.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{entrySummary(seq.entry)}</p>
                  </div>
                </div>
                <TextStatus tone={seqTone(seq.status)} label={seq.status === 'active' ? 'On' : seq.status[0]!.toUpperCase() + seq.status.slice(1)} className="shrink-0 text-xs" />
              </div>
              <div className="flex items-center gap-4 border-t border-border/50 pt-2.5 text-xs text-muted-foreground tabular-nums">
                <span>{seq.stepCount} {seq.stepCount === 1 ? 'email' : 'emails'}</span>
                <span>· {seq.enrollments.active.toLocaleString()} active</span>
                <span className="ml-auto">Updated {new Date(seq.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New automation"
        description="Choose what starts this workflow. You can add email steps next."
        footer={
          <>
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button variant="primary" loading={create.isPending} disabled={!name.trim() || (entryType === 'tag' && !tagId)} onClick={() => {
              const entry = entryType === 'tag' && tagId ? { type: 'tag' as const, tagId } : { type: entryType === 'tag' ? ('manual' as const) : entryType }
              create.mutate({ newsletterId: current.id, name: name.trim(), entry })
            }}>
              Create automation
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {create.error && <Banner kind="danger">{create.error.message}</Banner>}
          <Field label="Name">
            {(id) => <Input id={id} autoFocus required placeholder="e.g. Welcome series" value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label="Trigger">
            {(id) => (
              <Select id={id} value={entryType} onChange={(e) => setEntryType(e.target.value as 'signup' | 'tag' | 'manual')}>
                <option value="signup">When someone subscribes</option>
                <option value="tag">When a tag is added</option>
                <option value="manual">Added manually or via API</option>
              </Select>
            )}
          </Field>
          {entryType === 'tag' && (
            <Field label="Tag">
              {(id) => (
                <Select id={id} value={tagId} onChange={(e) => setTagId(e.target.value)}>
                  <option value="">Choose a tag…</option>
                  {tags.data?.tags.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </form>
      </Modal>
    </div>
  )
}

function StepInspector({
  step,
  newsletterId,
  sequenceId,
  canEdit,
  onClose,
}: {
  step: SequenceDetail['steps'][number]
  newsletterId: string
  sequenceId: string
  canEdit: boolean
  onClose: () => void
}) {
  const { toast } = useFeedback()
  const campaign = useActionQuery('campaigns.get', { campaignId: step.campaignId })
  const [delayDays, setDelayDays] = useState(step.delayDays)
  const [subject, setSubject] = useState(step.subject)
  const [source, setSource] = useState('')
  const [initialized, setInitialized] = useState(false)
  const [testEmail, setTestEmail] = useState('')

  if (campaign.data && !initialized) {
    setSubject(campaign.data.subject)
    setSource(campaign.data.source || '')
    setInitialized(true)
  }

  const updateStep = useAction('sequences.updateStep', { invalidate: ['sequences.get', 'sequences.list', 'campaigns.get'] })
  const updateCampaign = useAction('campaigns.update', { invalidate: ['campaigns.get', 'sequences.get'] })
  const sendTest = useAction('campaigns.sendTest', { onSuccess: () => toast('Test email sent.') })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    try {
      if (delayDays !== step.delayDays) {
        await updateStep.mutateAsync({ newsletterId, sequenceId, stepId: step.id, revision: step.revision, delayDays })
      }
      if (campaign.data) {
        await updateCampaign.mutateAsync({
          campaignId: step.campaignId,
          revision: campaign.data.revision,
          subject,
          format: 'markdown',
          source,
        })
      }
      toast('Step saved.')
      onClose()
    } catch {}
  }

  return (
    <aside className="flex h-full w-full max-w-md flex-col border-l border-border/60 bg-background">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border/60 px-4">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-md bg-muted text-foreground">
            <Mail className="size-3.5" />
          </span>
          <h2 className="text-sm font-semibold text-foreground">Email step #{step.position + 1}</h2>
        </div>
        <IconButton label="Close panel" size="sm" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {(updateStep.error || updateCampaign.error || sendTest.error) && (
          <Banner kind="danger">{updateStep.error?.message || updateCampaign.error?.message || sendTest.error?.message}</Banner>
        )}
        <Field label="Days after entering" hint="Day 0 is the welcome email. Steps send on Day 1 or later.">
          {(id) => <Input id={id} type="number" min={1} max={730} disabled={!canEdit} value={delayDays} onChange={(e) => setDelayDays(Math.max(1, Number(e.target.value) || 1))} />}
        </Field>
        <Field label="Subject">
          {(id) => <Input id={id} disabled={!canEdit} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject…" />}
        </Field>
        <Field label="Body (Markdown)" hint="You can also open the full visual block editor for this email.">
          {(id) => <Textarea id={id} disabled={!canEdit} className="min-h-48 font-mono text-xs" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Write your automated email…" />}
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button type="submit" variant="primary" loading={updateStep.isPending || updateCampaign.isPending}>
              Save step
            </Button>
          )}
          <LinkButton to={`/campaigns/${step.campaignId}`} size="md" variant="secondary">
            Open full editor
          </LinkButton>
        </div>

        <div className="mt-2 space-y-2 border-t border-border/60 pt-4">
          <p className="text-xs font-medium text-foreground">Send test email</p>
          <div className="flex gap-2">
            <Input type="email" placeholder="you@example.com" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
            <Button
              size="md"
              icon={<Send />}
              disabled={!testEmail.trim()}
              loading={sendTest.isPending}
              onClick={() => sendTest.mutate({ campaignId: step.campaignId, to: [testEmail.trim()] })}
            >
              Test
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Sends this step using your newsletter sender and theme.</p>
        </div>
      </form>
    </aside>
  )
}

function PeopleDrawer({ sequenceId, newsletterId, canEdit, onClose }: { sequenceId: string; newsletterId: string; canEdit: boolean; onClose: () => void }) {
  const [email, setEmail] = useState('')
  const { toast } = useFeedback()
  const enrollments = useActionQuery('sequences.listEnrollments', { newsletterId, sequenceId })
  const stats = useActionQuery('sequences.stats', { newsletterId, sequenceId })
  const contacts = useActionQuery('contacts.list', { newsletterId, search: email || undefined, limit: 5 }, { enabled: canEdit && email.trim().length > 1 })
  const enroll = useAction('sequences.enroll', { invalidate: ['sequences.listEnrollments', 'sequences.stats', 'sequences.get'], onSuccess: () => { setEmail(''); toast('Contact enrolled.') } })
  const exit = useAction('sequences.exit', { invalidate: ['sequences.listEnrollments', 'sequences.stats', 'sequences.get'] })

  return (
    <aside className="flex h-full w-full max-w-md flex-col border-l border-border/60 bg-background">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border/60 px-4">
        <div className="flex items-center gap-2">
          <Users className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">People</h2>
          {stats.data && <span className="text-xs text-muted-foreground tabular-nums">{stats.data.enrollments.active} active</span>}
        </div>
        <IconButton label="Close people" size="sm" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {stats.data && (
          <div className="grid grid-cols-3 gap-2">
            {[
              ['Active', stats.data.enrollments.active],
              ['Completed', stats.data.enrollments.completed],
              ['Exited', stats.data.enrollments.exited],
            ].map(([lbl, val]) => (
              <div key={String(lbl)} className="rounded-lg bg-muted/50 p-2.5 text-center">
                <p className="text-lg font-semibold tabular-nums">{Number(val).toLocaleString()}</p>
                <p className="text-[11px] text-muted-foreground">{lbl}</p>
              </div>
            ))}
          </div>
        )}

        {canEdit && (
          <div className="space-y-2 rounded-xl bg-card p-3 shadow-border">
            <p className="text-xs font-medium text-foreground">Enroll a contact</p>
            <Input placeholder="Search contact by email…" value={email} onChange={(e) => setEmail(e.target.value)} />
            {enroll.error && <p className="text-xs text-destructive">{enroll.error.message}</p>}
            {contacts.data?.contacts.length ? (
              <ul className="divide-y divide-border/50">
                {contacts.data.contacts.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <AvatarContact email={c.email} name={c.name} size={22} />
                      <span className="truncate text-xs text-foreground">{c.email}</span>
                    </span>
                    <Button size="xs" icon={<UserPlus />} loading={enroll.isPending} onClick={() => enroll.mutate({ newsletterId, sequenceId, contactId: c.id })}>
                      Enroll
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}

        {enrollments.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : enrollments.data?.enrollments.length ? (
          <ul className="divide-y divide-border/50 rounded-xl bg-card shadow-border">
            {enrollments.data.enrollments.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <Link to={`/contacts/${e.contactId}`} className="block truncate text-sm font-medium text-foreground hover:underline">
                    {e.email}
                  </Link>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                    <StatusBadge status={e.status} />
                    <span>{e.nextStep ? `Next: Step ${e.nextStep.position + 1}` : 'No pending step'}</span>
                  </div>
                </div>
                {canEdit && e.status === 'active' && (
                  <Button size="xs" variant="ghost" onClick={() => exit.mutate({ newsletterId, sequenceId, contactId: e.contactId })}>
                    Exit
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState plain title="No one enrolled yet" body="Turn on the automation or enroll a contact above." />
        )}
      </div>
    </aside>
  )
}

function AutomationCanvasPage() {
  const { id = '' } = useParams()
  const { current, account } = useSession()
  const { confirm, toast } = useFeedback()
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null)
  const [showPeople, setShowPeople] = useState(false)
  const newsletterId = current?.id ?? ''

  const query = useActionQuery('sequences.get', { newsletterId, sequenceId: id }, { enabled: !!newsletterId && !!id })
  const stats = useActionQuery('sequences.stats', { newsletterId, sequenceId: id }, { enabled: !!newsletterId && !!id })
  const activate = useAction('sequences.activate', { invalidate: ['sequences.get', 'sequences.list'], onSuccess: () => toast('Automation turned on.') })
  const pause = useAction('sequences.pause', { invalidate: ['sequences.get', 'sequences.list'], onSuccess: () => toast('Automation paused.') })
  const resume = useAction('sequences.resume', { invalidate: ['sequences.get', 'sequences.list'], onSuccess: () => toast('Automation resumed.') })
  const addStep = useAction('sequences.addStep', {
    invalidate: ['sequences.get', 'sequences.list'],
    onSuccess: (s) => {
      if (s?.id) setSelectedStepId(s.id)
    },
  })
  const deleteStep = useAction('sequences.deleteStep', { invalidate: ['sequences.get', 'sequences.list'] })
  const reorder = useAction('sequences.reorderSteps', { invalidate: ['sequences.get', 'sequences.list'] })

  const seq = query.data
  useDocumentTitle(seq ? `${seq.name} · Automations` : 'Automation')

  if (query.isPending) return <div className="p-8"><Skeleton className="h-96 w-full rounded-xl" /></div>
  if (query.error || !seq) return <div className="p-8"><Banner kind="danger">{query.error?.message || 'Automation not found.'}</Banner></div>

  const canEdit = !!(account?.owner || account?.grants[seq.newsletterId] === 'admin')
  const selectedStep = seq.steps.find((s) => s.id === selectedStepId) ?? null
  const lastDelay = seq.steps.at(-1)?.delayDays ?? 0

  const moveStep = (index: number, delta: -1 | 1) => {
    const ids = seq.steps.map((s) => s.id)
    const target = index + delta
    if (target < 0 || target >= ids.length) return
    const copy = [...ids]
    ;[copy[index], copy[target]] = [copy[target]!, copy[index]!]
    reorder.mutate({ newsletterId: seq.newsletterId, sequenceId: seq.id, stepIds: copy })
  }

  return (
    <div className="flex h-[calc(100dvh-var(--plan-bar-height))] flex-col overflow-hidden">
      {/* MailCheap Canvas Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background/95 px-4 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link to="/automations" aria-label="Back to Automations" className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <ChevronLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate text-sm font-semibold text-foreground">{seq.name}</h1>
              <TextStatus tone={seqTone(seq.status)} label={seq.status === 'active' ? 'On' : seq.status[0]!.toUpperCase() + seq.status.slice(1)} className="text-xs" />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            variant={showPeople ? 'primary' : 'secondary'}
            icon={<Users />}
            onClick={() => {
              setSelectedStepId(null)
              setShowPeople((p) => !p)
            }}
          >
            People {stats.data ? `(${stats.data.enrollments.active})` : ''}
          </Button>
          {canEdit && seq.status === 'draft' && (
            <Button size="sm" variant="primary" icon={<Play />} loading={activate.isPending} onClick={() => activate.mutate({ newsletterId: seq.newsletterId, sequenceId: seq.id })}>
              Turn on
            </Button>
          )}
          {canEdit && seq.status === 'active' && (
            <Button size="sm" icon={<Pause />} loading={pause.isPending} onClick={() => pause.mutate({ newsletterId: seq.newsletterId, sequenceId: seq.id })}>
              Pause
            </Button>
          )}
          {canEdit && seq.status === 'paused' && (
            <Button size="sm" variant="primary" icon={<Play />} loading={resume.isPending} onClick={() => resume.mutate({ newsletterId: seq.newsletterId, sequenceId: seq.id })}>
              Resume
            </Button>
          )}
        </div>
      </header>

      {(activate.error || pause.error || resume.error || addStep.error || deleteStep.error || reorder.error) && (
        <div className="px-4 pt-3">
          <Banner kind="danger">
            {activate.error?.message || pause.error?.message || resume.error?.message || addStep.error?.message || deleteStep.error?.message || reorder.error?.message}
          </Banner>
        </div>
      )}

      {/* Dot-grid Visual Canvas + Right Inspector Drawer */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className="flex min-w-0 flex-1 flex-col items-center overflow-y-auto px-4 py-10"
          style={{ backgroundImage: 'radial-gradient(var(--border) 1px, transparent 1px)', backgroundSize: '20px 20px' }}
        >
          {/* Trigger Node */}
          <div className="w-full max-w-sm rounded-xl bg-card p-4 shadow-border">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                {seq.entry.type === 'tag' ? <Tag className="size-4" /> : <Zap className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Trigger</p>
                <p className="truncate text-sm font-semibold text-foreground">{entrySummary(seq.entry)}</p>
              </div>
            </div>
          </div>

          {/* Email Step Nodes */}
          {seq.steps.map((step, index) => {
            const stepStats = stats.data?.steps.find((s) => s.stepId === step.id)
            const isSelected = selectedStepId === step.id
            return (
              <div key={step.id} className="flex w-full max-w-sm flex-col items-center">
                {/* Connector + Wait Pill */}
                <div className="flex flex-col items-center">
                  <div className="h-5 w-px bg-border" />
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground shadow-border">
                    <Clock className="size-3" aria-hidden />
                    Day {step.delayDays}
                  </span>
                  <div className="h-5 w-px bg-border" />
                </div>

                {/* Email Node Card */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setShowPeople(false)
                    setSelectedStepId(step.id)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setShowPeople(false)
                      setSelectedStepId(step.id)
                    }
                  }}
                  className={cx(
                    'w-full cursor-pointer rounded-xl bg-card p-4 text-left shadow-border transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.99]',
                    isSelected && 'ring-2 ring-foreground',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                      <Mail className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Email #{index + 1}</p>
                      <p className="truncate text-sm font-semibold text-foreground">{step.subject || 'Untitled email'}</p>
                      {stepStats && (
                        <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                          {stepStats.sent.toLocaleString()} sent · {stepStats.opens.toLocaleString()} opened · {stepStats.clicks.toLocaleString()} clicked
                        </p>
                      )}
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                        <IconButton label="Move up" size="xs" disabled={index === 0 || reorder.isPending} onClick={() => moveStep(index, -1)}>
                          <ArrowUp />
                        </IconButton>
                        <IconButton label="Move down" size="xs" disabled={index === seq.steps.length - 1 || reorder.isPending} onClick={() => moveStep(index, 1)}>
                          <ArrowDown />
                        </IconButton>
                        <IconButton
                          label="Delete step"
                          size="xs"
                          disabled={deleteStep.isPending}
                          onClick={async () => {
                            if (await confirm({ title: 'Delete this email step?', body: 'Pending sends for this step will stop.', confirmLabel: 'Delete step', danger: true })) {
                              deleteStep.mutate({ newsletterId: seq.newsletterId, sequenceId: seq.id, stepId: step.id })
                              if (selectedStepId === step.id) setSelectedStepId(null)
                            }
                          }}
                        >
                          <Trash2 />
                        </IconButton>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}

          {/* Add Step Connector */}
          <div className="h-6 w-px bg-border" />
          {canEdit && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus />}
              loading={addStep.isPending}
              onClick={() =>
                addStep.mutate({
                  newsletterId: seq.newsletterId,
                  sequenceId: seq.id,
                  delayDays: seq.steps.length === 0 ? 1 : lastDelay + 2,
                  subject: `Email ${seq.steps.length + 1}`,
                })
              }
            >
              Add email step
            </Button>
          )}

          {/* End Pill */}
          <div className="h-6 w-px bg-border" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
            <Flag className="size-3" aria-hidden />
            End
          </span>
        </div>

        {selectedStep && (
          <StepInspector
            key={selectedStep.id}
            step={selectedStep}
            newsletterId={seq.newsletterId}
            sequenceId={seq.id}
            canEdit={canEdit}
            onClose={() => setSelectedStepId(null)}
          />
        )}
        {showPeople && <PeopleDrawer sequenceId={seq.id} newsletterId={seq.newsletterId} canEdit={canEdit} onClose={() => setShowPeople(false)} />}
      </div>
    </div>
  )
}

export const automationsFeature: Feature = {
  name: 'automations',
  nav: [{ to: '/automations', label: 'Automations', icon: Workflow }],
  routes: [
    { path: 'automations', element: <AutomationsList /> },
    { path: 'automations/:id', element: <AutomationCanvasPage /> },
  ],
}
