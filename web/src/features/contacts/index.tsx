import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Code2, Download, FileUp, Filter, FormInput, Plus, Search, Tag, Trash2, UserPlus, Users, X } from 'lucide-react'
import type { Contact, ContactStatus } from '../../../../server/account/contacts/index.ts'
import type { Filter as SegmentFilter } from '../../../../server/account/segments/index.ts'
import type { ActionInput } from '../../../../server/registry.ts'
import { useAction, useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle, useSession } from '../../lib/session.tsx'
import { Banner, Button, Card, cx, EmptyState, Field, Input, LinkButton, Modal, PageHeader, Select, Skeleton, sourceLabel, statusLabel, Table, useFeedback } from '../../ui/index.tsx'
import { AvatarContact, suggestEmailTypo, TextStatus } from '../../ui/mailcheap.tsx'
import { FilterBuilder, isComplete } from '../segments/FilterBuilder.tsx'
import { FieldsForm } from './FieldsForm.tsx'
import { ContactPage } from './ContactPage.tsx'
import { ContactSettings } from './Settings.tsx'
import { SuppressionsPage } from './Suppressions.tsx'
import type { Feature } from '../../app/feature.ts'

const STATUS_TABS: { id: ContactStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'subscribed', label: 'Active' },
  { id: 'unconfirmed', label: 'Pending' },
  { id: 'unsubscribed', label: 'Unsubscribed' },
  { id: 'bounced', label: 'Bounced' },
  { id: 'cleaned', label: 'Dormant' },
]

function contactTone(status: string): 'good' | 'wait' | 'bad' | 'none' {
  if (status === 'subscribed') return 'good'
  if (status === 'unconfirmed') return 'wait'
  if (status === 'bounced' || status === 'complained') return 'bad'
  return 'none'
}

function AddContactsModal({ newsletterId, open, onClose }: { newsletterId: string; open: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<'choose' | 'manual'>('choose')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [fields, setFields] = useState<Contact['fields']>({})
  const [result, setResult] = useState('')
  const defs = useActionQuery('contactFields.list', { newsletterId }, { enabled: open && mode === 'manual' })
  const create = useAction('contacts.create', { invalidate: ['contacts.list', 'segments.count', 'stats.overview'] })
  const typo = suggestEmailTypo(email)

  const close = () => {
    setMode('choose')
    setEmail('')
    setName('')
    setFields({})
    setResult('')
    onClose()
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const r = await create.mutateAsync({ newsletterId, email, name, fields })
      if (r.outcome === 'suppressed') setResult('This address opted out or is suppressed. Only the contact can confirm a new subscription.')
      else close()
    } catch {}
  }

  return (
    <Modal open={open} onClose={close} title={mode === 'choose' ? 'Add contacts' : 'Add a contact'} description={mode === 'choose' ? 'Choose how you want to add people to your list.' : undefined} width={480}>
      {mode === 'choose' ? (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Link
            to="/imports"
            onClick={close}
            className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-border transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.99]"
          >
            <span className="grid size-9 place-items-center rounded-lg bg-muted text-foreground">
              <FileUp className="size-4" />
            </span>
            <p className="text-sm font-medium text-foreground">Import CSV</p>
            <p className="text-xs text-muted-foreground">Upload subscribers from Substack, Beehiiv, Mailchimp or CSV.</p>
          </Link>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className="flex flex-col gap-2 rounded-xl bg-card p-4 text-left shadow-border transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.99]"
          >
            <span className="grid size-9 place-items-center rounded-lg bg-muted text-foreground">
              <UserPlus className="size-4" />
            </span>
            <p className="text-sm font-medium text-foreground">Add by hand</p>
            <p className="text-xs text-muted-foreground">Add a single person with their name and fields.</p>
          </button>
          <Link
            to="/settings/forms"
            onClick={close}
            className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-border transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.99]"
          >
            <span className="grid size-9 place-items-center rounded-lg bg-muted text-foreground">
              <FormInput className="size-4" />
            </span>
            <p className="text-sm font-medium text-foreground">Signup form</p>
            <p className="text-xs text-muted-foreground">Embed a signup form or share your hosted subscribe page.</p>
          </Link>
          <Link
            to="/docs"
            onClick={close}
            className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-border transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.99]"
          >
            <span className="grid size-9 place-items-center rounded-lg bg-muted text-foreground">
              <Code2 className="size-4" />
            </span>
            <p className="text-sm font-medium text-foreground">API or MCP</p>
            <p className="text-xs text-muted-foreground">Sync subscribers from your app, webhook, or AI agent.</p>
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          <Field label="Email">
            {(id) => <Input id={id} autoFocus type="email" required maxLength={320} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="alex@example.com" />}
          </Field>
          {typo && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Did you mean{' '}
              <button type="button" onClick={() => setEmail(typo)} className="font-medium underline">
                {typo}
              </button>
              ?
            </p>
          )}
          <Field label="Name">
            {(id) => <Input id={id} maxLength={200} value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Rivera" />}
          </Field>
          <FieldsForm definitions={defs.data?.fields ?? []} values={fields} onChange={setFields} />
          <p className="text-xs text-muted-foreground">Only add people who have agreed to receive this newsletter.</p>
          {(create.error || defs.error) && <Banner kind="danger">{create.error?.message ?? defs.error?.message}</Banner>}
          {result && <Banner>{result}</Banner>}
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setMode('choose')}>Back</Button>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Add contact
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function ContactsPage() {
  const { current } = useSession()
  return current ? <ContactList key={current.id} newsletterId={current.id} /> : <EmptyState icon={<Users />} title="Choose a newsletter" body="Create a newsletter before adding contacts." />
}

function ContactList({ newsletterId }: { newsletterId: string }) {
  useDocumentTitle('Contacts')
  const { account } = useSession()
  const { confirm, toast } = useFeedback()
  const canEdit = !!(account?.owner || account?.grants[newsletterId] === 'admin')
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<ContactStatus | undefined>()
  const [tagId, setTagId] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [filter, setFilter] = useState<SegmentFilter | null>(null)
  const [sort, setSort] = useState<'createdAt' | 'email' | 'name'>('createdAt')
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc')
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const [selected, setSelected] = useState<string[]>([])
  const [bulkTag, setBulkTag] = useState('')

  const tags = useActionQuery('tags.list', { newsletterId })
  const query = useActionQuery('contacts.list', {
    newsletterId,
    search: search || undefined,
    status,
    tagId: tagId || undefined,
    filter: isComplete(filter) ? filter : null,
    sort,
    direction,
    cursor: cursors.at(-1),
  })
  const bulk = useAction('contacts.bulk', { invalidate: ['contacts.list', 'contacts.get', 'segments.count'] })

  const reset = () => {
    setCursors([undefined])
    setSelected([])
  }

  const runBulk = async (operation: ActionInput<'contacts.bulk'>['operation'], tagIds: string[] = []) => {
    if (['delete', 'unsubscribe'].includes(operation)) {
      const ok = await confirm({
        title: `${operation === 'delete' ? 'Delete' : 'Unsubscribe'} ${selected.length} contacts?`,
        body: operation === 'delete' ? 'Deleted addresses stay protected against future imports.' : 'They will stop receiving this newsletter.',
        confirmLabel: operation === 'delete' ? 'Delete' : 'Unsubscribe',
        danger: true,
      })
      if (!ok) return
    }
    try {
      await bulk.mutateAsync({ newsletterId, contactIds: selected, operation, tagIds })
      toast(`Updated ${selected.length} ${selected.length === 1 ? 'contact' : 'contacts'}.`)
      setSelected([])
      setBulkTag('')
    } catch {}
  }

  const rows = query.data?.contacts ?? []
  const statusCounts = query.data?.statusCounts ?? {}
  const allTotal = Object.values(statusCounts).reduce((a, b) => a + b, 0)
  const allOnPageSelected = rows.length > 0 && rows.every((c) => selected.includes(c.id))

  return (
    <div className="flex min-w-0 flex-col gap-5 pb-16">
      <PageHeader
        title="Contacts"
        meta={query.data ? <span className="text-sm font-normal text-muted-foreground tabular-nums">{allTotal.toLocaleString()}</span> : undefined}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton to="/segments" variant="secondary" icon={<Filter />}>
              Segments
            </LinkButton>
            {canEdit && (
              <a
                href={'/api/actions/contacts.export?newsletterId=' + encodeURIComponent(newsletterId)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Download className="size-4" aria-hidden />
                Export
              </a>
            )}
            {canEdit && (
              <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
                Add contacts
              </Button>
            )}
          </div>
        }
      />

      <AddContactsModal newsletterId={newsletterId} open={adding} onClose={() => setAdding(false)} />

      {/* Status Filter Pills (MailCheap 1:1) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_TABS.map((t) => {
          const active = (t.id === 'all' && !status) || status === t.id
          const count = t.id === 'all' ? allTotal : (statusCounts[t.id] ?? 0)
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setStatus(t.id === 'all' ? undefined : t.id)
                reset()
              }}
              className={cx(
                'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors',
                active ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              <span>{t.label}</span>
              <span className="opacity-70 tabular-nums">{count.toLocaleString()}</span>
            </button>
          )
        })}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search contacts"
            type="search"
            placeholder="Search name or email…"
            className="pl-8"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              reset()
            }}
          />
        </div>
        <Select
          aria-label="Contact tag"
          className="!w-40"
          value={tagId}
          onChange={(e) => {
            setTagId(e.target.value)
            reset()
          }}
        >
          <option value="">All tags</option>
          {tags.data?.tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Sort contacts"
          className="!w-36"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value === 'email' ? 'email' : e.target.value === 'name' ? 'name' : 'createdAt')
            reset()
          }}
        >
          <option value="createdAt">Added date</option>
          <option value="email">Email</option>
          <option value="name">Name</option>
        </Select>
        <Button
          size="md"
          aria-label="Reverse sort direction"
          onClick={() => {
            setDirection(direction === 'asc' ? 'desc' : 'asc')
            reset()
          }}
        >
          {direction === 'asc' ? '↑' : '↓'}
        </Button>
        <Button size="md" variant={showFilters || filter ? 'primary' : 'secondary'} icon={<Filter />} onClick={() => setShowFilters(!showFilters)}>
          Filters{filter ? ' •' : ''}
        </Button>
      </div>

      {showFilters && (
        <Card className="p-4">
          <FilterBuilder
            newsletterId={newsletterId}
            value={filter}
            onChange={(next) => {
              setFilter(next)
              reset()
            }}
          />
        </Card>
      )}

      {(query.error || bulk.error) && <Banner kind="danger">{query.error?.message ?? bulk.error?.message}</Banner>}

      {query.isPending ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : !rows.length ? (
        <EmptyState
          icon={<Users />}
          title={search || status || tagId || filter ? 'No contacts match' : 'No contacts yet'}
          body={search || status || tagId || filter ? 'Try clearing a filter or searching for another email.' : 'Import a CSV, add someone by hand, or share your signup form.'}
          action={
            canEdit ? (
              <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
                Add contacts
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Table
            head={
              <tr>
                {canEdit && (
                  <th className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all contacts on this page"
                      checked={allOnPageSelected}
                      onChange={() => setSelected(allOnPageSelected ? [] : rows.map((c) => c.id))}
                    />
                  </th>
                )}
                <th>Contact</th>
                <th>Status</th>
                <th>Tags</th>
                <th className="text-right">Opens</th>
                <th className="text-right">Clicks</th>
                <th>Added</th>
              </tr>
            }
          >
            {rows.map((c) => {
              const typo = suggestEmailTypo(c.email)
              return (
                <tr key={c.id}>
                  {canEdit && (
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${c.email}`}
                        checked={selected.includes(c.id)}
                        onChange={() => setSelected((list) => (list.includes(c.id) ? list.filter((id) => id !== c.id) : [...list, c.id]))}
                      />
                    </td>
                  )}
                  <td>
                    <Link to={`/contacts/${c.id}`} className="flex items-center gap-2.5">
                      <AvatarContact email={c.email} name={c.name} size={28} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate font-medium text-foreground hover:underline">{c.email}</span>
                          {typo && (
                            <span title={`Possible typo: ${typo}`} className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                              Typo?
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {c.name || sourceLabel(c.source)}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td>
                    <TextStatus tone={contactTone(c.status)} label={statusLabel(c.status)} />
                  </td>
                  <td>
                    <div className="flex max-w-44 flex-wrap gap-1">
                      {c.tags.slice(0, 3).map((t) => (
                        <span key={t.id} className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                          {t.name}
                        </span>
                      ))}
                      {c.tags.length > 3 && <span className="text-xs text-muted-foreground">+{c.tags.length - 3}</span>}
                    </div>
                  </td>
                  <td className="text-right text-muted-foreground tabular-nums">{c.stats.opens.toLocaleString()}</td>
                  <td className="text-right text-muted-foreground tabular-nums">{c.stats.clicks.toLocaleString()}</td>
                  <td className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">{new Date(c.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                </tr>
              )
            })}
          </Table>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="tabular-nums">{query.data?.total.toLocaleString() ?? rows.length} matching contacts</span>
            <div className="flex gap-2">
              <Button size="sm" disabled={cursors.length <= 1} onClick={() => setCursors(cursors.slice(0, -1))}>
                Previous
              </Button>
              <Button size="sm" disabled={!query.data?.nextCursor} onClick={() => query.data?.nextCursor && setCursors([...cursors, query.data.nextCursor])}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      {/* MailCheap Floating Bulk Toolbar */}
      {canEdit && selected.length > 0 && (
        <div className="animate-enter fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit max-w-[calc(100vw-2rem)] flex-wrap items-center gap-2 rounded-2xl bg-popover px-3 py-2 shadow-float ring-1 ring-foreground/10">
          <span className="px-1.5 text-sm font-medium text-foreground tabular-nums">{selected.length} selected</span>
          <Select aria-label="Choose tag" className="h-8 !w-36 text-xs" value={bulkTag} onChange={(e) => setBulkTag(e.target.value)}>
            <option value="">Choose tag…</option>
            {tags.data?.tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <Button size="sm" icon={<Tag />} disabled={!bulkTag} loading={bulk.isPending} onClick={() => void runBulk('tag', [bulkTag])}>
            Add tag
          </Button>
          <Button size="sm" variant="secondary" loading={bulk.isPending} onClick={() => void runBulk('unsubscribe')}>
            Unsubscribe
          </Button>
          <Button size="sm" variant="danger" icon={<Trash2 />} loading={bulk.isPending} onClick={() => void runBulk('delete')}>
            Delete
          </Button>
          <Button size="xs" variant="ghost" aria-label="Clear selection" onClick={() => setSelected([])}>
            <X className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  )
}

export const contactsFeature: Feature = {
  name: 'contacts',
  nav: [{ to: '/contacts', label: 'Contacts', icon: Users }],
  routes: [
    { path: 'contacts', element: <ContactsPage /> },
    { path: 'contacts/:id', element: <ContactPage /> },
  ],
  settings: [
    { to: '/settings/contacts', label: 'Tags and fields' },
    { to: '/settings/suppressions', label: 'Suppressions', role: 'owner' },
  ],
  settingsRoutes: [
    { path: 'contacts', element: <ContactSettings /> },
    { path: 'suppressions', element: <SuppressionsPage /> },
  ],
}
