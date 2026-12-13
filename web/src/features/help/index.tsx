import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BookOpen, Brush, ChevronRight, Globe, KeyRound, Mail, Search, Sparkles, Users, Workflow } from 'lucide-react'
import type { Feature } from '../../app/feature.ts'
import { useDocumentTitle } from '../../lib/session.tsx'
import { Card, Input, LinkButton, PageHeader } from '../../ui/index.tsx'

interface HelpArticle {
  slug: string
  title: string
  summary: string
  icon: typeof BookOpen
  linkTo: string
  linkLabel: string
  sections: { heading: string; body: string }[]
}

const ARTICLES: HelpArticle[] = [
  {
    slug: 'getting-started',
    title: 'Getting started',
    summary: 'Set up your newsletter, verify your domain, and send your first issue.',
    icon: Sparkles,
    linkTo: '/',
    linkLabel: 'Open overview',
    sections: [
      { heading: '1. Configure your newsletter', body: 'Give your newsletter a name, handle, and postal address in Settings → General & sender.' },
      { heading: '2. Verify a sending domain', body: 'Add your domain under Domains and publish the SPF, DKIM, and DMARC records at your DNS provider.' },
      { heading: '3. Add subscribers and send', body: 'Import a CSV under Contacts, draft an issue in Campaigns, send yourself a test email, and hit send.' },
    ],
  },
  {
    slug: 'domains',
    title: 'Domains & DNS verification',
    summary: 'Publish SPF, DKIM, and DMARC records and fix common DNS issues.',
    icon: Globe,
    linkTo: '/domains',
    linkLabel: 'Open domains',
    sections: [
      { heading: 'Adding a domain', body: 'Go to Domains and enter your root domain or a dedicated sending subdomain like mail.example.com.' },
      { heading: 'Cloudflare proxy warning', body: 'If you use Cloudflare, set CNAME records to DNS only (grey cloud). Proxied records cannot verify DKIM.' },
      { heading: 'Daily health checks', body: 'MailCorgi checks your verified domains automatically so broken DNS records are caught early.' },
    ],
  },
  {
    slug: 'campaigns',
    title: 'Campaigns, reports & click map',
    summary: 'Write issues in visual, Markdown, or HTML mode and inspect delivery reports.',
    icon: Mail,
    linkTo: '/campaigns',
    linkLabel: 'Open campaigns',
    sections: [
      { heading: 'Write → Review → Send', body: 'Draft with live autosave, check deliverability warnings and test emails on Review, then send immediately or schedule.' },
      { heading: 'Click map & link stats', body: 'Open any sent issue report and switch to Click map to see ranked click percentages right on your email preview.' },
      { heading: 'Recipients & inboxes', body: 'Filter recipients by Opened, Clicked, Didn’t open, or Bounced, inspect inbox providers, and export CSVs.' },
    ],
  },
  {
    slug: 'automations',
    title: 'Automations & drip sequences',
    summary: 'Send automated welcome series and tag-triggered email flows.',
    icon: Workflow,
    linkTo: '/automations',
    linkLabel: 'Open automations',
    sections: [
      { heading: 'Triggers', body: 'Start an automation when someone subscribes, when a tag is added, or enroll contacts manually and via API.' },
      { heading: 'Visual canvas', body: 'Click any email step to edit its delay, subject, and body, or send a test email before turning the workflow on.' },
      { heading: 'People & stats', body: 'Open the People panel on the canvas to view active, completed, and exited subscribers or enroll someone manually.' },
    ],
  },
  {
    slug: 'contacts',
    title: 'Contacts, imports & segments',
    summary: 'Manage subscribers, custom fields, tags, and dynamic segments.',
    icon: Users,
    linkTo: '/contacts',
    linkLabel: 'Open contacts',
    sections: [
      { heading: 'Filtering & bulk actions', body: 'Filter contacts by status pill, tag, search, or advanced conditions. Select rows to bulk tag, unsubscribe, or delete.' },
      { heading: 'Segments', body: 'Save reusable filters under Segments to see share of list, 30-day open and click rates vs list average, and target campaigns.' },
      { heading: 'Suppressions & consent', body: 'Unsubscribed, bounced, and complained addresses stay protected from accidental re-imports.' },
    ],
  },
  {
    slug: 'design',
    title: 'Design, website & signup forms',
    summary: 'Customize your email theme, public web archive, and embeddable forms.',
    icon: Brush,
    linkTo: '/settings/design',
    linkLabel: 'Open design',
    sections: [
      { heading: 'Email & web theme', body: 'Pick a preset or tune colors, typography, and layout under Settings → Design.' },
      { heading: 'Signup forms', body: 'Copy an embeddable form or share your hosted subscribe page from Settings → Signup forms.' },
    ],
  },
  {
    slug: 'api-mcp',
    title: 'REST API & AI agents (MCP)',
    summary: 'Automate your newsletter with REST, OpenAPI, llms.txt, and MCP.',
    icon: KeyRound,
    linkTo: '/api-keys',
    linkLabel: 'Open API keys',
    sections: [
      { heading: 'MCP server', body: 'Point Claude, Cursor, or any MCP client to /mcp. Approve with OAuth or pass an API key in the Authorization header.' },
      { heading: 'OpenAPI & llms.txt', body: 'Read /api/v1/openapi.json or /llms.txt for the complete schema of every action.' },
    ],
  },
]

function HelpIndex() {
  useDocumentTitle('Help')
  const [q, setQ] = useState('')
  const filtered = ARTICLES.filter((a) => !q.trim() || `${a.title} ${a.summary} ${a.sections.map((s) => s.body).join(' ')}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Help center" description="Guides for every part of MailCorgi." />
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input placeholder="Search help articles…" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {filtered.map((a, idx) => (
          <Link
            key={a.slug}
            to={`/help/${a.slug}`}
            style={{ '--stagger': idx } as React.CSSProperties}
            className="animate-enter group flex items-center gap-3.5 rounded-xl bg-card p-4 shadow-border transition-[box-shadow,scale] hover:shadow-border-hover active:scale-[0.99]"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-foreground/80">
              <a.icon className="size-[18px]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{a.title}</span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{a.summary}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
          </Link>
        ))}
      </div>
    </div>
  )
}

function HelpArticlePage() {
  const { slug } = useParams()
  const article = ARTICLES.find((a) => a.slug === slug) ?? ARTICLES[0]!
  useDocumentTitle(`${article.title} · Help`)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        parent={{ label: 'Help', to: '/help' }}
        title={article.title}
        description={article.summary}
        action={
          <LinkButton to={article.linkTo} variant="primary" size="sm">
            {article.linkLabel}
          </LinkButton>
        }
      />
      <Card className="divide-y divide-border/60 overflow-hidden">
        {article.sections.map((s) => (
          <section key={s.heading} className="space-y-1.5 p-5">
            <h2 className="text-sm font-semibold text-foreground">{s.heading}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{s.body}</p>
          </section>
        ))}
      </Card>
    </div>
  )
}

export const helpFeature: Feature = {
  name: 'help',
  routes: [
    { path: 'help', element: <HelpIndex /> },
    { path: 'help/:slug', element: <HelpArticlePage /> },
  ],
}
