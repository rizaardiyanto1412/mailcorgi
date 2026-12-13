import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChartColumn, Check, Copy, Ellipsis, Eye, EyeOff, Mail, Plus, Search, Send, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import type { Feature } from '../../app/feature.ts'
import type { Campaign, CampaignStatus } from '../../../../server/account/campaigns/index.ts'
import { nodeSchema } from '../../../../server/account/render/doc.ts'
import { useSession, useDocumentTitle } from '../../lib/session.tsx'
import { callAction, useAction, useActionQuery, actionKey, ApiError } from '../../lib/api.ts'
import { Banner, Button, Card, cx, EmptyState, IconButton, MenuItem, Popover, Field, Input, LinkButton, PageHeader, Select, Skeleton, Spinner, StatusBadge, Textarea, useFeedback } from '../../ui/index.tsx'
import { SegmentToggle, TextStatus } from '../../ui/mailcheap.tsx'
import { Preview } from './Preview.tsx'
import { SenderOverride } from './Sender.tsx'
import { AudiencePicker } from './Audience.tsx'
import { Progress, SendStep, TestSend } from './SendStep.tsx'
import { loadChunk } from '../../lib/reload.ts'

const CampaignEditor = lazy(loadChunk(() => import('./Editor.tsx').then((module) => ({ default: module.CampaignEditor }))))

function statusTone(status: string): 'good' | 'wait' | 'bad' | 'none' {
  if (status === 'sent') return 'good'
  if (status === 'sending' || status === 'scheduled') return 'wait'
  if (status === 'paused' || status === 'canceled') return 'bad'
  return 'none'
}

function CampaignList() {
  useDocumentTitle('Campaigns')
  const { current } = useSession()
  const [status, setStatus] = useState<CampaignStatus | 'all'>('all')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const navigate = useNavigate()
  const { confirm } = useFeedback()
  const list = useActionQuery('campaigns.list', { newsletterId: current?.id ?? '', status: status === 'all' ? undefined : status, search, offset }, { enabled: !!current })
  const create = useAction('campaigns.create', { invalidate: ['campaigns.list'], onSuccess: (c) => navigate(`/campaigns/${c.id}`) })
  const duplicate = useAction('campaigns.duplicate', { invalidate: ['campaigns.list'], onSuccess: (c) => navigate(`/campaigns/${c.id}`) })
  const remove = useAction('campaigns.delete', { invalidate: ['campaigns.list'] })

  if (!current) {
    return (
      <EmptyState
        icon={<Mail />}
        title="Choose a newsletter"
        body="Create your first newsletter to start writing."
        action={<LinkButton to="/welcome" variant="primary">Create a newsletter</LinkButton>}
      />
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Campaigns"
        action={
          <Button variant="primary" icon={<Plus />} loading={create.isPending} onClick={() => create.mutate({ newsletterId: current.id })}>
            New campaign
          </Button>
        }
      />

      {create.error && <Banner kind="danger">{create.error.message}</Banner>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentToggle
          value={status}
          onChange={(v) => {
            setStatus(v)
            setOffset(0)
          }}
          options={[
            { id: 'all', label: 'All' },
            { id: 'draft', label: 'Drafts' },
            { id: 'scheduled', label: 'Scheduled' },
            { id: 'sending', label: 'Sending' },
            { id: 'sent', label: 'Sent' },
          ]}
        />
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search campaigns"
            placeholder="Search campaigns…"
            className="pl-8"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setOffset(0)
            }}
          />
        </div>
      </div>

      {list.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : list.error ? (
        <Banner kind="danger">{list.error.message}</Banner>
      ) : !list.data.campaigns.length ? (
        <EmptyState
          icon={<Send />}
          title={search || status !== 'all' ? 'No matching campaigns' : 'Write your first issue'}
          body="Draft an issue, preview it across devices, and send it to your subscribers."
          action={
            <Button variant="primary" onClick={() => create.mutate({ newsletterId: current.id })}>
              New campaign
            </Button>
          }
        />
      ) : (
        <>
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border/50">
              {list.data.campaigns.map((c) => {
                const target = c.status === 'sent' ? `/campaigns/${c.id}/report` : `/campaigns/${c.id}`
                return (
                  <li key={c.id} className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40">
                    <Link to={target} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{c.subject || 'Untitled issue'}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <TextStatus tone={statusTone(c.status)} label={c.status[0]!.toUpperCase() + c.status.slice(1)} className="text-xs" />
                        <span>· Updated {new Date(c.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      </div>
                    </Link>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {c.status === 'sent' && (
                        <LinkButton to={`/campaigns/${c.id}/report`} size="sm" variant="ghost" icon={<ChartColumn />}>
                          Report
                        </LinkButton>
                      )}
                      <Popover
                        align="end"
                        width={180}
                        trigger={({ ref, ...props }) => (
                          <IconButton ref={ref} {...props} label="Campaign actions" size="sm">
                            <Ellipsis />
                          </IconButton>
                        )}
                      >
                        {(close) => (
                          <>
                            <MenuItem
                              icon={<Eye />}
                              onSelect={() => {
                                close()
                                navigate(`/campaigns/${c.id}`)
                              }}
                            >
                              {c.status === 'draft' ? 'Edit draft' : 'View issue'}
                            </MenuItem>
                            {c.status === 'sent' && (
                              <MenuItem
                                icon={<ChartColumn />}
                                onSelect={() => {
                                  close()
                                  navigate(`/campaigns/${c.id}/report`)
                                }}
                              >
                                View report
                              </MenuItem>
                            )}
                            <MenuItem
                              icon={<Copy />}
                              onSelect={() => {
                                close()
                                duplicate.mutate({ campaignId: c.id })
                              }}
                            >
                              Duplicate
                            </MenuItem>
                            {c.status === 'draft' && (
                              <MenuItem
                                danger
                                icon={<Trash2 />}
                                onSelect={async () => {
                                  close()
                                  if (await confirm({ title: 'Delete this draft?', body: 'This cannot be undone.', confirmLabel: 'Delete draft', danger: true })) {
                                    remove.mutate({ campaignId: c.id, revision: c.revision })
                                  }
                                }}
                              >
                                Delete draft
                              </MenuItem>
                            )}
                          </>
                        )}
                      </Popover>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="tabular-nums">{list.data.total.toLocaleString()} campaigns</span>
            <div className="flex gap-2">
              <Button size="sm" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 30))}>
                Previous
              </Button>
              <Button size="sm" disabled={offset + 30 >= list.data.total} onClick={() => setOffset(offset + 30)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function CampaignPage() {
  const { id = '' } = useParams()
  const [reloadVersion, setReloadVersion] = useState(0)
  const campaign = useActionQuery('campaigns.get', { campaignId: id }, { refetchOnWindowFocus: false, refetchOnReconnect: false })
  useDocumentTitle(campaign.data?.subject || 'Write an issue')
  return campaign.isPending ? (
    <Skeleton className="h-64 w-full rounded-xl" />
  ) : campaign.error ? (
    <Banner kind="danger">{campaign.error.message}</Banner>
  ) : (
    <Draft
      key={`${id}:${reloadVersion}`}
      initial={campaign.data}
      reload={async () => {
        await campaign.refetch()
        setReloadVersion((version) => version + 1)
      }}
    />
  )
}

const STEPS: { id: 'write' | 'review' | 'send'; label: string }[] = [
  { id: 'write', label: 'Write' },
  { id: 'review', label: 'Review' },
  { id: 'send', label: 'Send' },
]

function Draft({ initial, reload }: { initial: Campaign; reload(): unknown }) {
  const [draft, setDraft] = useState({
    subject: initial.subject,
    previewText: initial.previewText,
    format: initial.format,
    sendFormat: initial.sendFormat,
    hideUnsubscribeFooter: initial.hideUnsubscribeFooter,
    fromDomainId: initial.fromDomainId,
    fromLocal: initial.fromLocal,
    fromName: initial.fromName,
    doc: initial.doc,
    source: initial.source,
    html: initial.html,
    text: initial.text,
    audience: initial.audience,
  })
  const [revision, setRevision] = useState(initial.revision)
  const [saved, setSaved] = useState(JSON.stringify(draft))
  const [saveState, setSaveState] = useState('Saved')
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [step, setStep] = useState<'write' | 'review' | 'send'>(initial.status === 'draft' ? 'write' : 'send')
  const [showPreview, setShowPreview] = useState(false)
  const saving = useRef(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { confirm } = useFeedback()
  const editable = initial.status === 'draft'
  const serialized = JSON.stringify(draft)
  const preview = useActionQuery('campaigns.preview', { campaignId: initial.id }, { enabled: showPreview || step !== 'write' })
  const refreshPreview = preview.refetch

  const save = useCallback(async () => {
    if (serialized === saved) return true
    if (!editable || saving.current || conflict) return false
    saving.current = true
    setSaveState('Saving…')
    try {
      const { fromDomainId, fromLocal, fromName, ...content } = draft
      const was: Record<string, unknown> = JSON.parse(saved)
      const sender = {
        ...(fromDomainId !== was.fromDomainId && { fromDomainId }),
        ...(fromLocal !== was.fromLocal && { fromLocal }),
        ...(fromName !== was.fromName && { fromName }),
      }
      const result = await callAction('campaigns.update', { campaignId: initial.id, revision, ...content, ...sender })
      queryClient.setQueryData(actionKey('campaigns.get', { campaignId: initial.id }), result)
      setRevision(result.revision)
      setSaved(serialized)
      setSaveState('Saved')
      setError('')
      void refreshPreview()
      return true
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not save this draft.'
      setError(message)
      setSaveState('Unsaved')
      if (e instanceof ApiError && e.status === 409) setConflict(true)
      return false
    } finally {
      saving.current = false
    }
  }, [editable, conflict, serialized, saved, initial.id, revision, draft, refreshPreview, queryClient])

  useEffect(() => {
    if (!editable || serialized === saved || conflict) return
    const timer = setTimeout(() => void save(), 900)
    return () => clearTimeout(timer)
  }, [serialized, saved, conflict, editable, save])

  useEffect(() => {
    if (serialized === saved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [serialized, saved])

  useEffect(() => {
    if (!editable) return
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 's' || e.defaultPrevented) return
      e.preventDefault()
      void save()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editable, save])

  const [actionError, setActionError] = useState('')
  const duplicate = useAction('campaigns.duplicate', { onSuccess: (c) => navigate(`/campaigns/${c.id}`) })
  const remove = useAction('campaigns.delete', { onSuccess: () => navigate('/campaigns') })
  const stepIndex = STEPS.findIndex((s) => s.id === step)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        parent={{ label: 'Campaigns', to: '/campaigns' }}
        title={draft.subject || 'Untitled issue'}
        meta={
          <span className="inline-flex items-center gap-2">
            <StatusBadge status={initial.status} />
            <span role="status" className="text-xs text-muted-foreground">
              {editable ? (serialized !== saved && saveState === 'Saved' ? 'Unsaved' : saveState) : initial.status === 'sent' ? 'Sent' : 'Locked'}
            </span>
          </span>
        }
        action={
          <div className="flex items-center gap-2">
            {initial.status === 'sent' && (
              <LinkButton to={`/campaigns/${initial.id}/report`} icon={<ChartColumn />}>
                View report
              </LinkButton>
            )}
            {editable && step === 'write' && (
              <Button
                icon={showPreview ? <EyeOff /> : <Eye />}
                onClick={() => {
                  setShowPreview(!showPreview)
                  void preview.refetch()
                }}
              >
                {showPreview ? 'Hide preview' : 'Preview'}
              </Button>
            )}
            {editable && (
              <Button variant={serialized === saved ? 'secondary' : 'primary'} disabled={serialized === saved} onClick={() => void save()}>
                Save
              </Button>
            )}
            <Popover
              align="end"
              width={200}
              trigger={({ ref, ...props }) => (
                <IconButton ref={ref} {...props} label="More actions" className="border border-border">
                  <Ellipsis />
                </IconButton>
              )}
            >
              {(close) => (
                <>
                  <MenuItem
                    icon={<Copy />}
                    onSelect={async () => {
                      close()
                      try {
                        if (!(await save())) return
                        duplicate.mutate({ campaignId: initial.id })
                      } catch (e) {
                        setActionError(e instanceof Error ? e.message : 'Could not duplicate.')
                      }
                    }}
                  >
                    Duplicate
                  </MenuItem>
                  {editable && (
                    <MenuItem
                      danger
                      icon={<Trash2 />}
                      onSelect={async () => {
                        close()
                        if (await confirm({ title: 'Delete this draft?', body: 'This cannot be undone.', confirmLabel: 'Delete draft', danger: true })) {
                          remove.mutate({ campaignId: initial.id, revision })
                        }
                      }}
                    >
                      Delete draft
                    </MenuItem>
                  )}
                </>
              )}
            </Popover>
          </div>
        }
      />

      {/* MailCheap Write → Review → Send step strip */}
      <div className="flex items-center gap-1 rounded-xl bg-muted/60 p-1">
        {STEPS.map((s, idx) => {
          const active = s.id === step
          const passed = idx < stepIndex
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setStep(s.id)
                if (serialized !== saved) void save()
                else void preview.refetch()
              }}
              className={cx(
                'flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-all',
                active ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span
                className={cx(
                  'grid size-5 place-items-center rounded-full text-[11px] font-semibold tabular-nums',
                  active ? 'bg-foreground text-background' : passed ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-muted-foreground/15 text-muted-foreground',
                )}
              >
                {passed ? <Check className="size-3" /> : idx + 1}
              </span>
              {s.label}
            </button>
          )
        })}
      </div>

      {error && (
        <Banner
          kind="danger"
          action={
            conflict ? (
              <Button
                size="sm"
                onClick={async () => {
                  if (await confirm({ title: 'Load the newer draft?', body: 'Your unsaved changes will be replaced.', confirmLabel: 'Load newer draft' })) reload()
                }}
              >
                Load newer draft
              </Button>
            ) : (
              <Button size="sm" onClick={() => void save()}>
                Retry
              </Button>
            )
          }
        >
          {error}
        </Banner>
      )}
      {(actionError || duplicate.error || remove.error) && <Banner kind="danger">{actionError || duplicate.error?.message || remove.error?.message}</Banner>}

      {step === 'write' ? (
        <>
          <Card className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Subject">
              {(id) => <Input id={id} disabled={!editable} maxLength={500} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} placeholder="Give your issue a subject" />}
            </Field>
            <Field label="Preview text">
              {(id) => <Input id={id} disabled={!editable} maxLength={1000} value={draft.previewText} onChange={(e) => setDraft({ ...draft, previewText: e.target.value })} placeholder="A little more reason to open" />}
            </Field>
          </Card>

          <div className="flex flex-wrap items-center gap-3">
            <Select
              aria-label="Content format"
              disabled={!editable}
              className="!w-44"
              value={draft.format}
              onChange={(e) => {
                const format = e.target.value
                if (format === 'doc' || format === 'markdown' || format === 'html') setDraft({ ...draft, format })
              }}
            >
              <option value="doc">Visual editor</option>
              <option value="markdown">Markdown</option>
              <option value="html">HTML</option>
            </Select>
            <label className="flex items-center gap-2 text-sm text-muted-foreground" title="No design, footer or tracking: it reads like an email you wrote by hand.">
              <input type="checkbox" disabled={!editable} checked={draft.sendFormat === 'plain'} onChange={(e) => setDraft({ ...draft, sendFormat: e.target.checked ? 'plain' : 'html' })} />
              Send as plain text
            </label>
            {draft.sendFormat === 'plain' && initial.kind !== 'welcome' && (
              <label className="flex items-center gap-2 text-sm text-muted-foreground" title="Leaves out the closing unsubscribe line. List-Unsubscribe headers are always sent.">
                <input type="checkbox" disabled={!editable} checked={draft.hideUnsubscribeFooter} onChange={(e) => setDraft({ ...draft, hideUnsubscribeFooter: e.target.checked })} />
                Hide the unsubscribe line
              </label>
            )}
            {!editable && (
              <Button
                onClick={() => {
                  setShowPreview(!showPreview)
                  void preview.refetch()
                }}
              >
                {showPreview ? 'Hide preview' : 'Show preview'}
              </Button>
            )}
          </div>

          <SenderOverride newsletterId={initial.newsletterId} value={draft} disabled={!editable} onChange={(next) => setDraft({ ...draft, ...next })} />

          <div className={showPreview ? 'grid items-start gap-5 lg:grid-cols-2' : ''}>
            <div className="space-y-5">
              {draft.format === 'doc' ? (
                <Suspense fallback={<Spinner />}>
                  <CampaignEditor
                    newsletterId={initial.newsletterId}
                    doc={draft.doc}
                    editable={editable && !conflict}
                    onSave={() => void save()}
                    onChange={(doc) => {
                      const parsed = nodeSchema.safeParse(doc)
                      if (parsed.success) setDraft((current) => ({ ...current, doc: parsed.data }))
                    }}
                  />
                </Suspense>
              ) : (
                <Field label={draft.format === 'markdown' ? 'Markdown source' : 'Email HTML'}>
                  {(id) => (
                    <Textarea
                      id={id}
                      disabled={!editable}
                      className="min-h-96 font-mono"
                      value={draft.format === 'markdown' ? draft.source : draft.html || draft.source}
                      onChange={(e) => setDraft(draft.format === 'markdown' ? { ...draft, source: e.target.value } : { ...draft, html: e.target.value, source: '' })}
                    />
                  )}
                </Field>
              )}
              {draft.format === 'html' && (
                <Field label="Plain text alternative">
                  {(id) => <Textarea id={id} disabled={!editable} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />}
                </Field>
              )}
              <AudiencePicker newsletterId={initial.newsletterId} value={draft.audience} disabled={!editable || conflict} onChange={(audience) => setDraft({ ...draft, audience })} />
            </div>
            {showPreview && (preview.error ? <Banner kind="danger">{preview.error.message}</Banner> : preview.data ? <Preview email={preview.data.email.html} web={preview.data.web.html} /> : <Spinner />)}
          </div>
        </>
      ) : (
        <>
          {serialized !== saved && <Banner kind="warn">Save your changes before reviewing or sending.</Banner>}
          {preview.error && <Banner kind="danger">{preview.error.message}</Banner>}
          {preview.data && (step === 'review' || editable) && (
            <>
              <Card className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-foreground">Review checklist</h2>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {Math.ceil(new TextEncoder().encode(preview.data.email.html).length / 1024)} KB · Subject: {preview.data.email.subject || 'No subject'}
                  </span>
                </div>
                {preview.data.checks.length ? (
                  preview.data.checks.map((check) => (
                    <Banner key={check.id} kind={check.level === 'error' ? 'danger' : 'warn'}>
                      {check.message}
                    </Banner>
                  ))
                ) : (
                  <Banner kind="ok">{editable ? 'Your issue looks ready to send.' : 'No problems found.'}</Banner>
                )}
                <TestSend campaignId={initial.id} />
              </Card>
              <Preview email={preview.data.email.html} web={preview.data.web.html} />
            </>
          )}
          {step === 'send' && (editable ? <SendStep campaign={initial} checks={preview.data?.checks ?? []} unsaved={serialized !== saved} onDone={reload} /> : <Progress campaign={initial} onChange={reload} />)}
        </>
      )}
    </div>
  )
}

export const campaignsFeature: Feature = {
  name: 'campaigns',
  nav: [{ to: '/campaigns', label: 'Campaigns', icon: Send }],
  routes: [
    { path: 'campaigns', element: <CampaignList /> },
    { path: 'campaigns/:id', element: <CampaignPage /> },
  ],
}
