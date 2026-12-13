import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Search } from 'lucide-react'
import type { Feature } from '../../app/feature.ts'
import { useActionQuery } from '../../lib/api.ts'
import { useDocumentTitle } from '../../lib/session.tsx'
import { Banner, Card, EmptyState, Input, LinkButton, PageHeader, Skeleton } from '../../ui/index.tsx'
import { BadgeMethod, SegmentToggle } from '../../ui/mailcheap.tsx'
import { Code } from '../apikeys/index.tsx'
import { curlExample } from '../../../../server/api/examples.ts'

export function ApiDocsPage() {
  useDocumentTitle('Docs')
  const query = useActionQuery('api.reference', {})
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'rest' | 'mcp'>('rest')

  const endpoints = query.data?.endpoints.filter((entry) => `${entry.method} ${entry.path} ${entry.name} ${entry.description}`.toLowerCase().includes(search.toLowerCase()))
  const mcpTools = [
    ...(query.data?.endpoints.filter((e) => e.tool) ?? []).map((e) => ({ name: e.tool!, description: e.description, effect: e.effect, role: 'member', input: e.input })),
    ...(query.data?.mcpOnlyTools ?? []),
  ].filter((t) => `${t.name} ${t.description}`.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="Docs"
        description="REST API endpoints, OpenAPI schema, and MCP tools for AI agents."
        action={
          <div className="flex items-center gap-2">
            <LinkButton to="/help" size="sm" variant="secondary">
              Help center
            </LinkButton>
            <LinkButton to="/api-keys" size="sm" variant="primary">
              API keys
            </LinkButton>
          </div>
        }
      />

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Quick start</h2>
          <div className="flex flex-wrap gap-3 text-xs">
            <a className="font-medium text-muted-foreground hover:text-foreground hover:underline" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
              openapi.json
            </a>
            <a className="font-medium text-muted-foreground hover:text-foreground hover:underline" href="/llms.txt" target="_blank" rel="noreferrer">
              llms.txt
            </a>
            <a className="font-medium text-muted-foreground hover:text-foreground hover:underline" href="/llms-full.txt" target="_blank" rel="noreferrer">
              llms-full.txt
            </a>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Create a key in{' '}
          <Link to="/api-keys" className="font-medium text-foreground underline">
            API keys
          </Link>{' '}
          and pass <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">Authorization: Bearer YOUR_API_KEY</code>. Writes accept{' '}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">Idempotency-Key</code> for 24 hours. MCP uses Streamable HTTP at{' '}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">/mcp</code>.
        </p>
        <Code>{'{ "error": { "code": "invalid_input", "message": "Explain the error", "details": {} } }'}</Code>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentToggle
          value={tab}
          onChange={setTab}
          options={[
            { id: 'rest', label: `REST endpoints (${endpoints?.length ?? 0})` },
            { id: 'mcp', label: `MCP tools (${mcpTools.length})` },
          ]}
        />
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Find an endpoint" placeholder="Filter endpoints or tools…" className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {query.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      ) : query.error ? (
        <Banner kind="danger">{query.error.message}</Banner>
      ) : tab === 'rest' ? (
        !endpoints?.length ? (
          <EmptyState icon={<BookOpen />} title="No matching endpoints" body="Try another endpoint name or path." />
        ) : (
          <div className="space-y-3">
            {endpoints.map((entry) => (
              <Card key={entry.name} className="flex min-w-0 flex-col gap-3 p-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <BadgeMethod method={entry.method} />
                  <h2 className="break-all font-mono text-sm font-semibold text-foreground">{entry.path}</h2>
                  {entry.tool && <span className="ml-auto rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">MCP: {entry.tool}</span>}
                </div>
                <p className="text-sm text-muted-foreground">{entry.description}</p>
                <details>
                  <summary className="cursor-pointer text-xs font-medium text-foreground">Request schema</summary>
                  <div className="mt-2.5">
                    <Code>{JSON.stringify(entry.input, null, 2)}</Code>
                  </div>
                </details>
                <Code>{curlExample(entry, window.location.origin)}</Code>
              </Card>
            ))}
          </div>
        )
      ) : !mcpTools.length ? (
        <EmptyState icon={<BookOpen />} title="No matching MCP tools" body="Try another tool name." />
      ) : (
        <div className="space-y-3">
          {mcpTools.map((tool) => (
            <Card key={tool.name} className="flex min-w-0 flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">{tool.name}</span>
                <span className="text-xs text-muted-foreground">
                  Role: {tool.role} · {tool.effect}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">{tool.description}</p>
              <Code>{JSON.stringify(tool.input, null, 2)}</Code>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

export const docsFeature: Feature = {
  name: 'docs',
  routes: [
    { path: 'docs', element: <ApiDocsPage /> },
    { path: 'docs/api', element: <ApiDocsPage /> },
  ],
}
