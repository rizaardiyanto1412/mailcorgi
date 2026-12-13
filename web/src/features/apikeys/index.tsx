import { useState } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound, Plus } from 'lucide-react'
import type { Feature } from '../../app/feature.ts'
import { useAction, useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle, useSession } from '../../lib/session.tsx'
import { Badge, Banner, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Skeleton, Table, useFeedback } from '../../ui/index.tsx'
import { ButtonCopy } from '../../ui/mailcheap.tsx'

export function Code({ children }: { children: string }) {
  return (
    <div className="relative rounded-lg bg-muted/60 p-3 pr-16 font-mono text-xs leading-relaxed text-foreground">
      <pre className="overflow-x-auto">
        <code>{children}</code>
      </pre>
      <div className="absolute top-2 right-2">
        <ButtonCopy value={children} label="" size="xs" />
      </div>
    </div>
  )
}

function ApiKeysPage() {
  useDocumentTitle('API keys')
  const { account } = useSession()
  const { toast, confirm } = useFeedback()
  const [cursor, setCursor] = useState<string>()
  const keys = useActionQuery('apikeys.list', { limit: 50, cursor }, { enabled: !!account?.owner })
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [access, setAccess] = useState<'full' | 'read'>('read')
  const [secret, setSecret] = useState('')
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null)
  const create = useAction('apikeys.create', { invalidate: ['apikeys.list'] })
  const edit = useAction('apikeys.rename', { invalidate: ['apikeys.list'] })
  const revoke = useAction('apikeys.revoke', { invalidate: ['apikeys.list'] })
  const origin = window.location.origin
  const close = () => {
    if (create.isPending) return
    setOpen(false)
    setSecret('')
    setName('')
    create.reset()
  }

  if (!account?.owner) {
    return <EmptyState icon={<KeyRound />} title="Only the account owner can manage API keys" body="Ask the owner to create a key for you." />
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="API keys"
        description="Connect apps and AI agents to your account via REST API or MCP."
        action={
          <Button variant="primary" icon={<Plus />} onClick={() => setOpen(true)}>
            Create key
          </Button>
        }
      />

      {keys.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : keys.error ? (
        <Banner kind="danger">{keys.error.message}</Banner>
      ) : keys.data?.keys.length ? (
        <Table
          head={
            <tr>
              <th>Key</th>
              <th>Access</th>
              <th>Last used</th>
              <th className="text-right">Actions</th>
            </tr>
          }
        >
          {keys.data.keys.map((key) => (
            <tr key={key.id}>
              <td>
                <span className="block font-medium text-foreground">{key.name}</span>
                <span className="font-mono text-xs text-muted-foreground">••••{key.last4}</span>
              </td>
              <td>
                <Badge tone={key.revokedAt ? 'danger' : key.access === 'full' ? 'accent' : 'neutral'}>
                  {key.revokedAt ? 'Revoked' : key.access === 'read' ? 'Read only' : 'Full access'}
                </Badge>
              </td>
              <td className="text-xs text-muted-foreground tabular-nums">{key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString() : 'Never'}</td>
              <td>
                <div className="flex justify-end gap-1.5">
                  {!key.revokedAt && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          edit.reset()
                          setRename({ id: key.id, name: key.name })
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={revoke.isPending}
                        onClick={async () => {
                          if (!(await confirm({ title: `Revoke ${key.name}?`, body: 'Clients using this key will lose access immediately.', confirmLabel: 'Revoke key', danger: true }))) return
                          try {
                            await revoke.mutateAsync({ keyId: key.id })
                            toast('Key revoked')
                          } catch (err) {
                            toast(err instanceof Error ? err.message : 'Could not revoke key', { kind: 'error' })
                          }
                        }}
                      >
                        Revoke
                      </Button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyState
          icon={<KeyRound />}
          title="No API keys yet"
          body="Create a key to connect your first app or MCP client."
          action={
            <Button variant="primary" icon={<Plus />} onClick={() => setOpen(true)}>
              Create key
            </Button>
          }
        />
      )}

      {(cursor || keys.data?.nextCursor) && (
        <div className="flex gap-2">
          <Button size="sm" disabled={!cursor} onClick={() => setCursor(undefined)}>
            First page
          </Button>
          <Button size="sm" disabled={!keys.data?.nextCursor} onClick={() => setCursor(keys.data?.nextCursor ?? undefined)}>
            Next page
          </Button>
        </div>
      )}

      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Connect an AI agent (MCP)</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Claude, Cursor, and VS Code support OAuth sign-in with just the server URL. Manage approved apps in{' '}
            <Link className="font-medium text-foreground underline" to="/settings/connected-apps">
              Connected apps
            </Link>
            .
          </p>
        </div>
        <Code>{`${origin}/mcp`}</Code>

        <div className="space-y-3 border-t border-border/60 pt-4">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">With an API key</h3>
          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">Claude Code</p>
            <Code>{`claude mcp add --transport http mailcorgi ${origin}/mcp --header "Authorization: Bearer YOUR_API_KEY"`}</Code>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">Cursor / MCP JSON</p>
            <Code>{JSON.stringify({ mcpServers: { mailcorgi: { url: `${origin}/mcp`, headers: { Authorization: 'Bearer YOUR_API_KEY' } } } }, null, 2)}</Code>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">REST API (curl)</p>
            <Code>{`curl '${origin}/api/v1/newsletters' \\\n  -H "Authorization: Bearer YOUR_API_KEY"`}</Code>
          </div>
          <div className="flex flex-wrap gap-4 pt-1 text-xs">
            <Link to="/docs" className="font-medium text-foreground underline">
              API &amp; MCP docs
            </Link>
            <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className="font-medium text-muted-foreground hover:text-foreground hover:underline">
              OpenAPI JSON
            </a>
            <a href="/llms.txt" target="_blank" rel="noreferrer" className="font-medium text-muted-foreground hover:text-foreground hover:underline">
              llms.txt
            </a>
          </div>
        </div>
      </Card>

      <Modal
        open={open}
        onClose={close}
        title={secret ? 'Save your API key' : 'Create API key'}
        description={secret ? 'This secret is shown once. Copy it before closing.' : 'Give this key a name and choose its access.'}
      >
        {secret ? (
          <div className="flex flex-col gap-3">
            <Code>{secret}</Code>
            <div className="flex justify-end gap-2">
              <ButtonCopy value={secret} label="Copy key" size="md" />
              <Button variant="primary" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={async (event) => {
              event.preventDefault()
              try {
                const result = await create.mutateAsync({ name, access })
                setSecret(result.secret)
                create.reset()
              } catch {}
            }}
          >
            <Field label="Name">
              {(id) => <Input id={id} autoFocus required maxLength={120} placeholder="e.g. Production sync" value={name} onChange={(event) => setName(event.target.value)} />}
            </Field>
            <Field label="Access">
              {(id) => (
                <Select id={id} value={access} onChange={(event) => setAccess(event.target.value === 'full' ? 'full' : 'read')}>
                  <option value="read">Read only</option>
                  <option value="full">Full access</option>
                </Select>
              )}
            </Field>
            {create.error && <Banner kind="danger">{create.error.message}</Banner>}
            <div className="flex justify-end gap-2">
              <Button onClick={close}>Cancel</Button>
              <Button type="submit" variant="primary" loading={create.isPending} disabled={!name.trim()}>
                Create key
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!rename} onClose={() => setRename(null)} title="Rename key">
        <form
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!rename) return
            try {
              await edit.mutateAsync({ keyId: rename.id, name: rename.name })
              setRename(null)
            } catch {}
          }}
        >
          <Field label="Name">
            {(id) => <Input id={id} autoFocus required maxLength={120} value={rename?.name ?? ''} onChange={(event) => setRename(rename ? { ...rename, name: event.target.value } : null)} />}
          </Field>
          {edit.error && <Banner kind="danger">{edit.error.message}</Banner>}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRename(null)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={edit.isPending} disabled={!rename?.name.trim()}>
              Save name
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export const apikeysFeature: Feature = {
  name: 'apikeys',
  routes: [{ path: 'api-keys', element: <ApiKeysPage /> }],
  settings: [{ to: '/settings/api', label: 'API & MCP', role: 'owner' }],
  settingsRoutes: [{ path: 'api', element: <ApiKeysPage /> }],
}
