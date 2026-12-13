import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronRight, Filter as FilterIcon, Plus, Trash2 } from 'lucide-react'
import type { Filter } from '../../../../server/account/segments/index.ts'
import type { ActionOutput } from '../../../../server/registry.ts'
import { useAction, useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle, useSession } from '../../lib/session.tsx'
import { Banner, Button, Card, EmptyState, Field, Input, Meter, Modal, PageHeader, Skeleton, statusLabel, Table, useFeedback } from '../../ui/index.tsx'
import { AvatarContact, TextStatus } from '../../ui/mailcheap.tsx'
import { FilterBuilder, isComplete } from './FilterBuilder.tsx'
import type { Feature } from '../../app/feature.ts'

type Segment = ActionOutput<'segments.list'>['segments'][number]

function SegmentEditorModal({ newsletterId, segment, open, onClose }: { newsletterId: string; segment: Segment | null; open: boolean; onClose: () => void }) {
  const [name, setName] = useState(segment?.name ?? '')
  const [filter, setFilter] = useState<Filter | null>(segment?.filter ?? null)
  const create = useAction('segments.create', { invalidate: ['segments.list'] })
  const update = useAction('segments.update', { invalidate: ['segments.list', 'segments.get'] })
  const complete = isComplete(filter)
  const count = useActionQuery('segments.count', { newsletterId, filter }, { enabled: open && complete })
  const { toast } = useFeedback()

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!name.trim() || !complete) return
    try {
      if (segment) await update.mutateAsync({ newsletterId, segmentId: segment.id, name: name.trim(), filter: filter ?? { all: [] } })
      else await create.mutateAsync({ newsletterId, name: name.trim(), filter: filter ?? { all: [] } })
      toast('Segment saved.')
      onClose()
    } catch {}
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={segment ? `Edit ${segment.name}` : 'New segment'}
      description="Filter contacts by status, tag, custom field, or engagement."
      width={620}
      footer={
        <>
          <span className="mr-auto text-xs text-muted-foreground tabular-nums">
            {!complete ? 'Finish each condition to count' : count.isFetching ? 'Counting…' : count.data ? `${count.data.count.toLocaleString()} matching contacts` : ''}
          </span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending || update.isPending} disabled={!name.trim() || !complete || !!count.error} onClick={() => void submit()}>
            Save segment
          </Button>
        </>
      }
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <Field label="Segment name">
          {(id) => <Input id={id} autoFocus required maxLength={120} placeholder="e.g. Engaged readers" value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <FilterBuilder newsletterId={newsletterId} value={filter} onChange={setFilter} />
        {(count.error || create.error || update.error) && <Banner kind="danger">{count.error?.message ?? create.error?.message ?? update.error?.message}</Banner>}
      </form>
    </Modal>
  )
}

function SegmentsPage() {
  useDocumentTitle('Segments')
  const { current, account } = useSession()
  const [creating, setCreating] = useState(false)
  const query = useActionQuery('segments.list', { newsletterId: current?.id ?? '' }, { enabled: !!current })

  if (!current) return <EmptyState icon={<FilterIcon />} title="Choose a newsletter" body="Create a newsletter to save contact filters." />
  const canEdit = !!(account?.owner || account?.grants[current.id] === 'admin')

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        parent={{ label: 'Contacts', to: '/contacts' }}
        title="Segments"
        action={
          canEdit ? (
            <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
              New segment
            </Button>
          ) : undefined
        }
      />

      <SegmentEditorModal key={creating ? 'new-open' : 'new-closed'} newsletterId={current.id} segment={null} open={creating} onClose={() => setCreating(false)} />

      {query.error && <Banner kind="danger">{query.error.message}</Banner>}
      {query.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      ) : !query.data?.segments.length ? (
        <EmptyState
          icon={<FilterIcon />}
          title="No segments yet"
          body="Group contacts by tags, fields, or opens and reuse them when sending campaigns."
          action={
            canEdit ? (
              <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
                New segment
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {query.data.segments.map((segment, idx) => (
            <Link
              key={segment.id}
              to={`/segments/${segment.id}`}
              style={{ '--stagger': idx } as React.CSSProperties}
              className="animate-enter group flex flex-col gap-3 rounded-xl bg-card p-4 shadow-border transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{segment.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {segment.count.toLocaleString()} contacts · {segment.share.toFixed(1)}% of list
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </div>
              <Meter value={segment.count} max={Math.max(1, segment.totalContacts)} label={`${segment.name} share of list`} />
              <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span>30d open rate: {segment.openRate30d.toFixed(1)}%</span>
                <span>Updated {new Date(segment.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function SegmentDetailPage() {
  const { id = '' } = useParams()
  const { current, account } = useSession()
  const navigate = useNavigate()
  const { confirm } = useFeedback()
  const [editing, setEditing] = useState(false)

  const detail = useActionQuery('segments.get', { newsletterId: current?.id ?? '', segmentId: id }, { enabled: !!current && !!id })
  const contacts = useActionQuery(
    'contacts.list',
    { newsletterId: current?.id ?? '', filter: detail.data?.segment.filter ?? null, limit: 30 },
    { enabled: !!current && !!detail.data },
  )
  const remove = useAction('segments.delete', { invalidate: ['segments.list'], onSuccess: () => navigate('/segments') })

  useDocumentTitle(detail.data ? `${detail.data.segment.name} · Segments` : 'Segment')

  if (!current) return <EmptyState title="Choose a newsletter" />
  const canEdit = !!(account?.owner || account?.grants[current.id] === 'admin')

  return (
    <div className="flex flex-col gap-6">
      {detail.error && <Banner kind="danger">{detail.error.message}</Banner>}
      {detail.isPending ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : (
        detail.data && (
          <>
            <PageHeader
              parent={{ label: 'Segments', to: '/segments' }}
              title={detail.data.segment.name}
              action={
                canEdit ? (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setEditing(true)}>
                      Edit rules
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      icon={<Trash2 />}
                      loading={remove.isPending}
                      onClick={async () => {
                        if (await confirm({ title: 'Delete this segment?', body: 'Contacts stay in your newsletter.', confirmLabel: 'Delete', danger: true })) {
                          remove.mutate({ newsletterId: current.id, segmentId: detail.data!.segment.id })
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                ) : undefined
              }
            />

            <SegmentEditorModal
              key={`${detail.data.segment.id}:${editing ? 'open' : 'closed'}`}
              newsletterId={current.id}
              segment={{ ...detail.data.segment, ...detail.data.stats }}
              open={editing}
              onClose={() => setEditing(false)}
            />

            {/* MailCheap 4-cell Segment Stats Card */}
            <Card className="overflow-hidden">
              <div className="grid divide-y divide-border/60 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">Contacts</p>
                  <p className="mt-1.5 text-2xl font-semibold tabular-nums">{detail.data.stats.count.toLocaleString()}</p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">{detail.data.stats.share.toFixed(1)}% of whole list</p>
                </div>
                <div className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">30d open rate</p>
                  <p className="mt-1.5 text-2xl font-semibold tabular-nums">{detail.data.stats.openRate30d.toFixed(1)}%</p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">List avg {detail.data.stats.listOpenRate30d.toFixed(1)}%</p>
                </div>
                <div className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">30d click rate</p>
                  <p className="mt-1.5 text-2xl font-semibold tabular-nums">{detail.data.stats.clickRate30d.toFixed(1)}%</p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">List avg {detail.data.stats.listClickRate30d.toFixed(1)}%</p>
                </div>
                <div className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">Campaigns sent</p>
                  <p className="mt-1.5 text-2xl font-semibold tabular-nums">{detail.data.stats.campaignsSent.toLocaleString()}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Targeted this segment</p>
                </div>
              </div>
            </Card>

            {contacts.isPending ? (
              <Skeleton className="h-48 w-full rounded-xl" />
            ) : contacts.data?.contacts.length ? (
              <Table
                head={
                  <tr>
                    <th>Matching contacts</th>
                    <th>Status</th>
                    <th className="text-right">Opens</th>
                    <th className="text-right">Clicks</th>
                  </tr>
                }
              >
                {contacts.data.contacts.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link to={`/contacts/${c.id}`} className="flex items-center gap-2.5 hover:underline">
                        <AvatarContact email={c.email} name={c.name} size={26} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-foreground">{c.email}</span>
                          {c.name && <span className="block truncate text-xs text-muted-foreground">{c.name}</span>}
                        </span>
                      </Link>
                    </td>
                    <td>
                      <TextStatus tone={c.status === 'subscribed' ? 'good' : 'none'} label={statusLabel(c.status)} />
                    </td>
                    <td className="text-right text-muted-foreground tabular-nums">{c.stats.opens}</td>
                    <td className="text-right text-muted-foreground tabular-nums">{c.stats.clicks}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState title="No contacts match this segment" body="Edit the segment rules to match more subscribers." />
            )}
          </>
        )
      )}
    </div>
  )
}

export const segmentsFeature: Feature = {
  name: 'segments',
  nav: [{ to: '/segments', label: 'Segments', icon: FilterIcon }],
  routes: [
    { path: 'segments', element: <SegmentsPage /> },
    { path: 'segments/:id', element: <SegmentDetailPage /> },
  ],
}
