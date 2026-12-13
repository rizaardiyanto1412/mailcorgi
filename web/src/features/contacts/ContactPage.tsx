import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Filter, Mail, MousePointerClick, Plus, Workflow, X } from 'lucide-react'
import type { ActionOutput } from '../../../../server/registry.ts'
import { useAction, useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle, useSession } from '../../lib/session.tsx'
import { Banner, Button, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton, sourceLabel, StatusBadge, statusLabel, useFeedback } from '../../ui/index.tsx'
import { AvatarContact, SegmentToggle, suggestEmailTypo, TextStatus } from '../../ui/mailcheap.tsx'
import { FieldsForm } from './FieldsForm.tsx'

type Details = ActionOutput<'contacts.get'>

interface TimelineEntry {
  key: string
  label: string
  subject?: string
  campaignId?: string
  at: number
}

function timeline(data: Details): TimelineEntry[] {
  const oldest = data.events.length === 100 ? data.events[99]!.at : -Infinity
  const entries: TimelineEntry[] = data.events.map((e) => ({ key: `e${e.id}`, label: e.type, campaignId: e.campaignId ?? undefined, at: e.at }))
  for (const d of data.deliveries) {
    if (d.sentAt >= oldest) entries.push({ key: `s${d.campaignId}`, label: 'Sent email', subject: d.subject, campaignId: d.campaignId, at: d.sentAt })
    if (d.openedAt !== null && d.openedAt >= oldest) entries.push({ key: `o${d.campaignId}`, label: 'Opened', subject: d.subject, campaignId: d.campaignId, at: d.openedAt })
    if (d.clickedAt !== null && d.clickedAt >= oldest) entries.push({ key: `c${d.campaignId}`, label: 'Clicked link', subject: d.subject, campaignId: d.campaignId, at: d.clickedAt })
  }
  return entries.sort((a, b) => b.at - a.at)
}

function contactTone(status: string): 'good' | 'wait' | 'bad' | 'none' {
  if (status === 'subscribed') return 'good'
  if (status === 'unconfirmed') return 'wait'
  if (status === 'bounced' || status === 'complained') return 'bad'
  return 'none'
}

function ContactDetails({ newsletterId, contactId }: { newsletterId: string; contactId: string }) {
  const { account } = useSession()
  const canEdit = !!(account?.owner || account?.grants[newsletterId] === 'admin')
  const [pages, setPages] = useState<(number | undefined)[]>([undefined])
  const [tab, setTab] = useState<'activity' | 'emails' | 'automations'>('activity')
  const query = useActionQuery('contacts.get', { newsletterId, contactId, beforeEventId: pages.at(-1) })
  const definitions = useActionQuery('contactFields.list', { newsletterId })
  const tagsList = useActionQuery('tags.list', { newsletterId })
  const update = useAction('contacts.update', { invalidate: ['contacts.get', 'contacts.list', 'segments.count'] })
  const bulk = useAction('contacts.bulk', { invalidate: ['contacts.get', 'contacts.list', 'segments.count'] })
  const unsubscribe = useAction('contacts.unsubscribe', { invalidate: ['contacts.get', 'contacts.list', 'segments.count'] })
  const remove = useAction('contacts.delete', { invalidate: ['contacts.list', 'segments.count'] })
  const { confirm, toast } = useFeedback()
  const navigate = useNavigate()

  const c = query.data?.contact
  const [name, setName] = useState('')
  const [fields, setFields] = useState<Record<string, string | number | boolean>>({})
  const [syncedKey, setSyncedKey] = useState('')
  const [tagId, setTagId] = useState('')

  if (c && syncedKey !== `${c.id}:${c.updatedAt}`) {
    setName(c.name)
    setFields(c.fields)
    setSyncedKey(`${c.id}:${c.updatedAt}`)
  }

  useDocumentTitle(c?.email ?? 'Contact')

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    if (!c) return
    try {
      await update.mutateAsync({
        newsletterId,
        contactId: c.id,
        name,
        fields,
        unsetFields: Object.keys(c.fields).filter((k) => !(k in fields)),
      })
      toast('Contact saved.')
    } catch {}
  }

  const toggleTag = async (operation: 'tag' | 'untag', id: string) => {
    if (!c) return
    try {
      await bulk.mutateAsync({ newsletterId, contactIds: [c.id], operation, tagIds: [id] })
      setTagId('')
    } catch {}
  }

  const doUnsubscribe = async () => {
    if (!(await confirm({ title: 'Unsubscribe this contact?', body: 'They will stop receiving this newsletter.', confirmLabel: 'Unsubscribe', danger: true }))) return
    try {
      await unsubscribe.mutateAsync({ newsletterId, contactId, reason: 'manual' })
      toast('Contact unsubscribed.')
    } catch {}
  }

  const doDelete = async () => {
    if (!(await confirm({ title: 'Delete this contact?', body: 'Their address will stay protected against future imports.', confirmLabel: 'Delete', danger: true }))) return
    try {
      await remove.mutateAsync({ newsletterId, contactId })
      navigate('/contacts')
    } catch {}
  }

  const typo = c ? suggestEmailTypo(c.email) : null
  const totalOpens = query.data?.deliveries.filter((d) => d.openedAt !== null).length ?? 0
  const totalClicks = query.data?.deliveries.filter((d) => d.clickedAt !== null).length ?? 0

  return (
    <div className="flex flex-col gap-6">
      {(query.error || unsubscribe.error || remove.error || update.error || bulk.error) && (
        <Banner kind="danger">{query.error?.message ?? unsubscribe.error?.message ?? remove.error?.message ?? update.error?.message ?? bulk.error?.message}</Banner>
      )}

      {query.isPending ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        query.data &&
        c && (
          <>
            <PageHeader
              parent={{ label: 'Contacts', to: '/contacts' }}
              title={c.name || c.email}
              meta={
                <span className="inline-flex items-center gap-2">
                  <AvatarContact email={c.email} name={c.name} size={28} />
                  <TextStatus tone={contactTone(c.status)} label={statusLabel(c.status)} />
                </span>
              }
              description={
                <span className="inline-flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{c.email}</span>
                  <span>· Added {new Date(c.createdAt).toLocaleDateString()}</span>
                  <span>· {sourceLabel(c.source)}</span>
                  {c.provider && c.provider !== 'other' && <span>· {c.provider}</span>}
                </span>
              }
              action={
                canEdit ? (
                  <div className="flex gap-2">
                    {['subscribed', 'unconfirmed'].includes(c.status) && (
                      <Button size="sm" onClick={() => void doUnsubscribe()} loading={unsubscribe.isPending}>
                        Unsubscribe
                      </Button>
                    )}
                    <Button size="sm" variant="danger" onClick={() => void doDelete()} loading={remove.isPending}>
                      Delete
                    </Button>
                  </div>
                ) : undefined
              }
            />

            {typo && (
              <Banner kind="warn">
                This address might have a typo in its domain. Did you mean <strong>{typo}</strong>?
              </Banner>
            )}

            {/* Quick Engagement KPI Strip */}
            <Card className="overflow-hidden">
              <div className="grid divide-y divide-border/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">Emails received</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{query.data.deliveries.length.toLocaleString()}</p>
                </div>
                <div className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">Opened</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{totalOpens.toLocaleString()}</p>
                </div>
                <div className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">Clicked</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{totalClicks.toLocaleString()}</p>
                </div>
              </div>
            </Card>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
              {/* Left: Activity / Emails / Automations */}
              <div className="flex flex-col gap-4">
                <SegmentToggle
                  value={tab}
                  onChange={setTab}
                  options={[
                    { id: 'activity', label: 'Activity' },
                    { id: 'emails', label: `Emails (${query.data.deliveries.length})` },
                    { id: 'automations', label: `Automations (${query.data.enrollments.length})` },
                  ]}
                />

                {tab === 'activity' && (
                  <Card className="overflow-hidden">
                    {timeline(query.data).length ? (
                      <ol className="divide-y divide-border/50">
                        {timeline(query.data).map((entry) => (
                          <li key={entry.key} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="size-1.5 shrink-0 rounded-full bg-foreground/40" aria-hidden />
                              <span className="font-medium capitalize text-foreground">{entry.label}</span>
                              {entry.subject && (
                                <span className="truncate text-muted-foreground">
                                  ·{' '}
                                  {entry.campaignId ? (
                                    <Link to={`/campaigns/${entry.campaignId}/report`} className="hover:underline">
                                      {entry.subject}
                                    </Link>
                                  ) : (
                                    entry.subject
                                  )}
                                </span>
                              )}
                            </span>
                            <time className="text-xs text-muted-foreground tabular-nums" dateTime={new Date(entry.at).toISOString()}>
                              {new Date(entry.at).toLocaleString()}
                            </time>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <EmptyState plain title="No activity yet" body="Signups, sends, opens and clicks appear here." />
                    )}
                    {(pages.length > 1 || query.data.nextEventId) && (
                      <div className="flex justify-between border-t border-border/60 p-3">
                        <Button size="sm" disabled={pages.length === 1} onClick={() => setPages(pages.slice(0, -1))}>
                          Newer
                        </Button>
                        <Button size="sm" disabled={!query.data.nextEventId} onClick={() => setPages([...pages, query.data?.nextEventId ?? undefined])}>
                          Older
                        </Button>
                      </div>
                    )}
                  </Card>
                )}

                {tab === 'emails' && (
                  <Card className="overflow-hidden">
                    {query.data.deliveries.length ? (
                      <ul className="divide-y divide-border/50">
                        {query.data.deliveries.map((d) => (
                          <li key={d.campaignId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                            <Link to={`/campaigns/${d.campaignId}/report`} className="min-w-0 flex-1 font-medium text-foreground hover:underline">
                              {d.subject || 'Untitled issue'}
                            </Link>
                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                              {d.openedAt && (
                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                  <Mail className="size-3" /> Opened
                                </span>
                              )}
                              {d.clickedAt && (
                                <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                                  <MousePointerClick className="size-3" /> Clicked
                                </span>
                              )}
                              <span className="tabular-nums">{new Date(d.sentAt).toLocaleDateString()}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <EmptyState plain title="No emails sent yet" body="Issues sent to this contact appear here." />
                    )}
                  </Card>
                )}

                {tab === 'automations' && (
                  <Card className="overflow-hidden">
                    {query.data.enrollments.length ? (
                      <ul className="divide-y divide-border/50">
                        {query.data.enrollments.map((e) => (
                          <li key={e.sequenceId} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                            <Link to={`/automations/${e.sequenceId}`} className="flex items-center gap-2 font-medium text-foreground hover:underline">
                              <Workflow className="size-4 text-muted-foreground" />
                              {e.name}
                            </Link>
                            <StatusBadge status={e.status} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <EmptyState plain title="Not in any automation" body="Automations this contact enters appear here." />
                    )}
                  </Card>
                )}
              </div>

              {/* Right Sidebar: Profile + Fields + Tags + Segments + Other Newsletters */}
              <div className="flex flex-col gap-4">
                <Card className="p-4">
                  <h2 className="mb-3 text-sm font-semibold text-foreground">About &amp; fields</h2>
                  <form onSubmit={saveProfile} className="flex flex-col gap-3.5">
                    <fieldset disabled={!canEdit} className="flex flex-col gap-3.5">
                      <Field label="Name">
                        {(id) => <Input id={id} maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />}
                      </Field>
                      <FieldsForm definitions={definitions.data?.fields ?? []} values={fields} onChange={setFields} />
                    </fieldset>
                    {canEdit && (
                      <Button type="submit" variant="primary" size="sm" className="self-start" loading={update.isPending}>
                        Save changes
                      </Button>
                    )}
                  </form>
                </Card>

                <Card className="p-4">
                  <h2 className="mb-3 text-sm font-semibold text-foreground">Tags</h2>
                  {query.data.tags.length ? (
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {query.data.tags.map((t) => (
                        <span key={t.id} className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                          {t.name}
                          {canEdit && (
                            <button
                              type="button"
                              aria-label={`Remove tag ${t.name}`}
                              disabled={bulk.isPending}
                              onClick={() => void toggleTag('untag', t.id)}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <X className="size-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mb-3 text-xs text-muted-foreground">No tags yet.</p>
                  )}
                  {canEdit && (
                    <div className="flex gap-2">
                      <Select aria-label="Tag to add" className="h-8 text-xs" value={tagId} onChange={(e) => setTagId(e.target.value)}>
                        <option value="">Add a tag…</option>
                        {tagsList.data?.tags
                          .filter((t) => !query.data?.tags.some((r) => r.id === t.id))
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                      </Select>
                      <Button size="sm" icon={<Plus />} disabled={!tagId} loading={bulk.isPending} onClick={() => void toggleTag('tag', tagId)}>
                        Add
                      </Button>
                    </div>
                  )}
                </Card>

                {query.data.segments.length > 0 && (
                  <Card className="p-4">
                    <h2 className="mb-2.5 text-sm font-semibold text-foreground">Matching segments</h2>
                    <div className="flex flex-wrap gap-1.5">
                      {query.data.segments.map((seg) => (
                        <Link
                          key={seg.id}
                          to={`/segments/${seg.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted/80"
                        >
                          <Filter className="size-3 text-muted-foreground" />
                          {seg.name}
                        </Link>
                      ))}
                    </div>
                  </Card>
                )}

                {query.data.otherNewsletters.length > 0 && (
                  <Card className="p-4">
                    <h2 className="mb-2.5 text-sm font-semibold text-foreground">Other newsletters</h2>
                    <ul className="space-y-1.5 text-xs">
                      {query.data.otherNewsletters.map((o) => (
                        <li key={o.newsletterId} className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-foreground">{o.newsletterName}</span>
                          <StatusBadge status={o.status} />
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </div>
            </div>
          </>
        )
      )}
    </div>
  )
}

export function ContactPage() {
  const { current } = useSession()
  const { id } = useParams()
  return current && id ? <ContactDetails key={current.id + id} newsletterId={current.id} contactId={id} /> : <EmptyState title="Choose a newsletter" body="Choose the newsletter this contact belongs to." />
}
