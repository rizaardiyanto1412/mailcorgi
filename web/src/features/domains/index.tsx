import { useState, type FormEvent } from 'react'
import { Globe, Plus, RefreshCw, Trash2 } from 'lucide-react'
import type { Feature } from '../../app/feature.ts'
import { useAction, useActionQuery } from '../../lib/api.ts'
import { Badge, Banner, Button, Card, EmptyState, Field, Input, Modal, NoAccess, PageHeader, Select, Skeleton, useFeedback } from '../../ui/index.tsx'
import { ButtonCopy, ImageFavicon, TextStatus } from '../../ui/mailcheap.tsx'
import { useCanAdmin, useDocumentTitle, useIsOwner } from '../../lib/session.tsx'

/** A host name that wraps after its dots, not in the middle of a label. */
const Breakable = ({ text }: { text: string }) => (
  <>
    {text.split('.').map((part, i) => (
      <span key={i}>
        {i > 0 && (
          <>
            .<wbr />
          </>
        )}
        {part}
      </span>
    ))}
  </>
)

function domainTone(status: string): 'good' | 'wait' | 'bad' | 'none' {
  if (status === 'verified') return 'good'
  if (status === 'pending') return 'wait'
  if (status === 'failed' || status === 'suspended') return 'bad'
  return 'none'
}

export function SenderDomainPicker({ newsletterId, value, onChange }: { newsletterId: string; value: string; onChange: (domainId: string) => void }) {
  const canAdmin = useCanAdmin(newsletterId)
  const query = useActionQuery('domains.senders', { newsletterId }, { enabled: canAdmin })
  if (!canAdmin) return null
  return (
    <Field label="Sender domain" hint={query.data?.length ? 'Only verified domains can send newsletters.' : 'Add and verify a sending domain in Domains.'}>
      {(id) => (
        <>
          <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={query.isPending}>
            <option value="">Choose a verified domain</option>
            {query.data?.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {domain.name}
              </option>
            ))}
          </Select>
          {query.error && <Banner kind="danger">{query.error.message}</Banner>}
        </>
      )}
    </Field>
  )
}

export function DomainsPage() {
  useDocumentTitle('Domains')
  const owner = useIsOwner()
  if (!owner) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Domains" description="Add your domain and publish its DNS records to send newsletters." />
        <NoAccess title="Only the owner manages sending domains" body="Sending domains belong to the whole account. Ask the owner to add or verify one." />
      </div>
    )
  }
  return <Domains />
}

function Domains() {
  const query = useActionQuery('domains.list', {})
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const feedback = useFeedback()
  const add = useAction('domains.add', {
    invalidate: ['domains.list'],
    onSuccess: () => {
      setName('')
      setAdding(false)
      feedback.toast('Domain added. Publish the DNS records below.')
    },
  })
  const check = useAction('domains.check', {
    invalidate: ['domains.list', 'domains.senders'],
    onSuccess: (d) => feedback.toast(d.status === 'verified' ? `${d.name} is verified.` : `Checked ${d.name}.`),
  })
  const remove = useAction('domains.delete', { invalidate: ['domains.list', 'domains.senders'] })
  const error = query.error || add.error || check.error || remove.error

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (!name.trim()) return
    add.mutate({ name: name.trim() })
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Domains"
        description="Send emails from your own domain with SPF, DKIM and DMARC."
        action={
          <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
            Add domain
          </Button>
        }
      />

      {error && <Banner kind="danger">{error.message}</Banner>}

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add a sending domain"
        description="Enter a root domain or subdomain you control (for example, mail.example.com)."
        footer={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button variant="primary" loading={add.isPending} disabled={!name.trim()} onClick={() => submit()}>
              Add domain
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-3">
          <Field label="Domain">
            {(id) => <Input id={id} autoFocus required placeholder="example.com" value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          {add.error && <Banner kind="danger">{add.error.message}</Banner>}
        </form>
      </Modal>

      {query.isPending && (
        <div className="space-y-3">
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      )}

      {query.data?.length === 0 && (
        <EmptyState
          icon={<Globe />}
          title="No sending domains yet"
          body="Add your domain, publish the DNS records at your registrar, and verify."
          action={
            <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
              Add domain
            </Button>
          }
        />
      )}

      {query.data?.map((domain, idx) => (
        <Card key={domain.id} style={{ '--stagger': idx } as React.CSSProperties} className="animate-enter overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <ImageFavicon domainOrUrl={domain.name} size={18} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="truncate text-sm font-semibold text-foreground">
                    <Breakable text={domain.name} />
                  </h2>
                  <TextStatus
                    tone={domainTone(domain.status)}
                    label={domain.status === 'verified' ? 'Verified' : domain.status === 'failed' ? 'Needs attention' : 'Pending verification'}
                    className="text-xs"
                  />
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {domain.lastCheckedAt ? `Checked ${new Date(domain.lastCheckedAt).toLocaleString()}` : 'Not checked yet'}
                  {domain.newsletters.length > 0 && ` · Used by ${domain.newsletters.map((n) => `${n.fromLocal}@${domain.name}`).join(', ')}`}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button size="sm" icon={<RefreshCw />} loading={check.isPending && check.variables?.domainId === domain.id} onClick={() => check.mutate({ domainId: domain.id })}>
                Check DNS
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 />}
                onClick={async () => {
                  if (await feedback.confirm({ title: `Remove ${domain.name}?`, body: 'Newsletters using this domain will need a new sender.', confirmLabel: 'Remove domain', danger: true })) {
                    remove.mutate({ domainId: domain.id })
                  }
                }}
              >
                Remove
              </Button>
            </div>
          </div>

          {domain.dnsProblem && (
            <div className="border-b border-border/60 px-4 py-3">
              <Banner kind="warn">{domain.dnsProblem}</Banner>
            </div>
          )}

          <div className="divide-y divide-border/50">
            {domain.records.map((record, i) => {
              const badgeTone = record.found ? 'ok' : record.problem === 'proxied' || record.problem === 'different' ? 'danger' : 'warn'
              const badgeText = record.found
                ? 'Verified'
                : record.problem === 'proxied'
                  ? 'Proxied'
                  : record.problem === 'different'
                    ? 'Mismatch'
                    : 'Missing'
              return (
                <div key={i} className="grid gap-3 px-4 py-3 sm:grid-cols-[90px_minmax(0,1fr)_auto] sm:items-center">
                  <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-1">
                    <Badge>{record.type}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {record.purpose}
                      {!record.required && ' (optional)'}
                    </span>
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-11 shrink-0 text-[11px] font-medium text-muted-foreground">Host</span>
                      <code className="min-w-0 flex-1 truncate rounded bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-foreground">
                        <Breakable text={record.name} />
                      </code>
                      <ButtonCopy value={record.name} label="" size="xs" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-11 shrink-0 text-[11px] font-medium text-muted-foreground">Value</span>
                      <code className="min-w-0 flex-1 truncate rounded bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground" title={record.value}>
                        {record.value}
                      </code>
                      <ButtonCopy value={record.value} label="" size="xs" />
                    </div>
                  </div>
                  <Badge tone={badgeTone} className="self-start sm:self-center">
                    {badgeText}
                  </Badge>
                </div>
              )
            })}
          </div>
        </Card>
      ))}
    </div>
  )
}

export const domainsFeature: Feature = {
  name: 'domains',
  routes: [{ path: 'domains', element: <DomainsPage /> }],
  settings: [{ to: '/settings/domains', label: 'Sending domains', role: 'owner' }],
  settingsRoutes: [{ path: 'domains', element: <DomainsPage /> }],
}
