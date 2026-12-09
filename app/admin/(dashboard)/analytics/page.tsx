import { Suspense } from 'react'
import Link from 'next/link'
import { Globe2, MousePointerClick, Eye, Users, Activity } from 'lucide-react'
import { AdminPageShell } from '@/components/admin-page-shell'
import { AdminContentSkeleton } from '@/components/admin-page-skeleton'
import { DevicesDonut, RankedBars, VisitsClicksChart } from '@/components/analytics-charts'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  ANALYTICS_RANGES,
  parseRange,
  rangeConfig,
  type AnalyticsRange,
} from '@/lib/analytics/core'
import { getAnalyticsSummary } from '@/lib/analytics/queries'
import { requireApprovedAdmin } from '@/lib/auth/session'
import { cn } from '@/lib/utils'

export const metadata = { title: 'Analytics' }

const nf = new Intl.NumberFormat('en-US')

function RangeTabs ({ range }: { range: AnalyticsRange }) {
  return (
    <nav aria-label="Date range" className="inline-flex rounded-lg border border-border/70 bg-background/45 p-1">
      {ANALYTICS_RANGES.map((r) => (
        <Link
          key={r}
          href={`/admin/analytics?range=${r}`}
          prefetch={false}
          aria-current={r === range ? 'page' : undefined}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
            r === range
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {r}
        </Link>
      ))}
    </nav>
  )
}

function DataCard ({
  title,
  description,
  empty,
  children,
  isEmpty,
}: {
  title: string
  description: string
  empty: string
  isEmpty: boolean
  children: React.ReactNode
}) {
  return (
    <Card className="border-border/70 bg-card/70 backdrop-blur">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {isEmpty ? (
          <p className="rounded-xl border border-dashed border-border/80 bg-background/45 px-4 py-8 text-center text-sm text-muted-foreground">
            {empty}
          </p>
        ) : children}
      </CardContent>
    </Card>
  )
}

async function AnalyticsContent ({ range }: { range: AnalyticsRange }) {
  await requireApprovedAdmin()
  let data: Awaited<ReturnType<typeof getAnalyticsSummary>>
  try {
    data = await getAnalyticsSummary(range)
  } catch (error) {
    console.error('Analytics summary failed', error)
    return (
      <Card className="border-border/70 bg-card/70">
        <CardHeader>
          <CardTitle>Analytics is not available yet</CardTitle>
          <CardDescription>
            The query failed. If this is a new deploy, run <code>pnpm db:migrate</code> so the{' '}
            <code>analytics_events</code> table (migration 0012) exists, then reload.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }
  const cfg = rangeConfig(range)

  const metrics = [
    { label: 'Visits', value: data.visits, icon: Eye, detail: 'Pageviews' },
    { label: 'Unique visitors', value: data.visitors, icon: Users, detail: 'Daily-rotating anonymous hashes' },
    { label: 'Sessions', value: data.sessions, icon: Activity, detail: 'Per browser tab' },
    { label: 'Clicks', value: data.clicks, icon: MousePointerClick, detail: 'Links and buttons' },
  ]

  return (
    <>
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((m) => (
          <Card key={m.label} className="border-border/70 bg-card/65 shadow-[0_18px_70px_rgb(0_0_0/0.14)] backdrop-blur">
            <CardHeader className="gap-3">
              <CardAction>
                <span className="flex size-9 items-center justify-center rounded-lg border border-border/70 bg-background/55 text-primary">
                  <m.icon className="size-4" />
                </span>
              </CardAction>
              <CardDescription>{m.label}</CardDescription>
              <CardTitle className="text-4xl font-semibold tabular-nums tracking-tight">
                {nf.format(m.value)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs leading-5 text-muted-foreground">{m.detail}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <Card className="relative border-border/70 bg-card/70 shadow-[0_24px_80px_rgb(0_0_0/0.12)] backdrop-blur">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
        <CardHeader>
          <CardAction>
            <Badge variant="outline" className="bg-background/45">{cfg.label}</Badge>
          </CardAction>
          <CardTitle>Visits and clicks over time</CardTitle>
          <CardDescription>
            {cfg.bucket === 'hour' ? 'Hourly' : 'Daily'} totals across the public site.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <VisitsClicksChart series={data.series} hourly={cfg.bucket === 'hour'} />
        </CardContent>
      </Card>

      <section className="grid gap-6 xl:grid-cols-2">
        <DataCard
          title="Top pages"
          description="Most viewed paths."
          empty="No pageviews in this range."
          isEmpty={data.topPages.length === 0}
        >
          <div className="mb-4">
            <RankedBars
              metric="Views"
              rows={data.topPages.slice(0, 6).map((p) => ({ name: p.path, value: p.views }))}
            />
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Page</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead className="text-right">Visitors</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.topPages.map((p) => (
                <TableRow key={p.path}>
                  <TableCell className="max-w-[18rem] truncate font-mono text-xs">{p.path}</TableCell>
                  <TableCell className="text-right tabular-nums">{nf.format(p.views)}</TableCell>
                  <TableCell className="text-right tabular-nums">{nf.format(p.visitors)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataCard>

        <DataCard
          title="Top clicks"
          description="Most clicked links and buttons, with the page they were on."
          empty="No clicks in this range."
          isEmpty={data.topClicks.length === 0}
        >
          <div className="mb-4">
            <RankedBars
              metric="Clicks"
              color="var(--chart-2)"
              rows={mergeClickLabels(data.topClicks).slice(0, 6)}
            />
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Label</TableHead>
                <TableHead>On page</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.topClicks.map((c) => (
                <TableRow key={`${c.label}|${c.target}|${c.path}`}>
                  <TableCell className="max-w-[16rem]">
                    <span className="block truncate font-medium">{c.label}</span>
                    {c.target ? (
                      <span className="block truncate font-mono text-[11px] text-muted-foreground">{c.target}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="max-w-[8rem] truncate font-mono text-xs">{c.path}</TableCell>
                  <TableCell className="text-right tabular-nums">{nf.format(c.clicks)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataCard>

        <DataCard
          title="Top referrers"
          description="Where visits came from. Direct and internal navigation are not listed."
          empty="No external referrers in this range."
          isEmpty={data.topReferrers.length === 0}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead className="text-right">Visits</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.topReferrers.map((r) => (
                <TableRow key={r.host}>
                  <TableCell className="truncate">{r.host}</TableCell>
                  <TableCell className="text-right tabular-nums">{nf.format(r.visits)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataCard>

        <div className="grid gap-6 sm:grid-cols-2">
          <DataCard
            title="Devices"
            description="Share of visits."
            empty="No data yet."
            isEmpty={data.devices.length === 0}
          >
            <DevicesDonut rows={data.devices} />
          </DataCard>
          <DataCard
            title="Countries"
            description="From Vercel's geo header."
            empty="No data yet."
            isEmpty={data.countries.length === 0}
          >
            <Split rows={data.countries} total={data.visits} icon />
          </DataCard>
        </div>
      </section>
    </>
  )
}

/** Same label clicked on several pages becomes one bar. */
function mergeClickLabels (
  rows: Array<{ label: string; target: string | null; clicks: number }>
) {
  const byLabel = new Map<string, { name: string; full: string; value: number }>()
  for (const r of rows) {
    const existing = byLabel.get(r.label)
    if (existing) existing.value += r.clicks
    else byLabel.set(r.label, { name: r.label, full: r.target ? `${r.label} → ${r.target}` : r.label, value: r.clicks })
  }
  return [...byLabel.values()].sort((a, b) => b.value - a.value)
}

function Split ({
  rows,
  total,
  icon,
}: {
  rows: Array<{ name: string; visits: number }>
  total: number
  icon?: boolean
}) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => {
        const pct = total > 0 ? Math.round((r.visits / total) * 100) : 0
        return (
          <li key={r.name} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-1.5">
                {icon ? <Globe2 className="size-3.5 text-muted-foreground" /> : null}
                {r.name}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {nf.format(r.visits)} · {pct}%
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary/80" style={{ width: `${pct}%` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default async function AdminAnalyticsPage ({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>
}) {
  const range = parseRange((await searchParams).range)

  return (
    <AdminPageShell
      title="Analytics"
      description="Anonymous, cookieless visits and clicks on the public site. Admin and API pages are never tracked, and visitors who send Do Not Track are skipped."
      actions={<RangeTabs range={range} />}
    >
      <Suspense key={range} fallback={<AdminContentSkeleton />}>
        <AnalyticsContent range={range} />
      </Suspense>
    </AdminPageShell>
  )
}
