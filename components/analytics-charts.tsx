'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type { SeriesPoint } from '@/lib/analytics/core'

const timeConfig = {
  views: { label: 'Visits', color: 'var(--chart-1)' },
  clicks: { label: 'Clicks', color: 'var(--chart-2)' },
} satisfies ChartConfig

/** Visits and clicks over time (area chart). Times are UTC so server and client render identically. */
export function VisitsClicksChart ({
  series,
  hourly,
}: {
  series: SeriesPoint[]
  hourly: boolean
}) {
  const tick = new Intl.DateTimeFormat('en-US', hourly
    ? { hour: 'numeric', timeZone: 'UTC' }
    : { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const full = new Intl.DateTimeFormat('en-US', hourly
    ? { month: 'short', day: 'numeric', hour: 'numeric', timeZone: 'UTC' }
    : { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
  const empty = series.every((p) => p.views === 0 && p.clicks === 0)

  return (
    <div className="relative">
      <ChartContainer config={timeConfig} className="aspect-auto h-64 w-full justify-start">
        <AreaChart data={series} margin={{ left: 0, right: 8, top: 8 }}>
          <defs>
            {(['views', 'clicks'] as const).map((key) => (
              <linearGradient key={key} id={`fill-${key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.55} />
                <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.05} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 4" />
          <XAxis
            dataKey="t"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={28}
            tickFormatter={(t: number) => tick.format(t)}
          />
          <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} />
          <ChartTooltip
            cursor={false}
            content={(
              <ChartTooltipContent
                indicator="dot"
                labelFormatter={(_, payload) => {
                  const t = payload?.[0]?.payload?.t
                  return typeof t === 'number' ? `${full.format(t)} UTC` : ''
                }}
              />
            )}
          />
          <Area
            dataKey="views"
            type="monotone"
            fill="url(#fill-views)"
            stroke="var(--color-views)"
            strokeWidth={2}
            isAnimationActive={false}
          />
          <Area
            dataKey="clicks"
            type="monotone"
            fill="url(#fill-clicks)"
            stroke="var(--color-clicks)"
            strokeWidth={2}
            isAnimationActive={false}
          />
          <ChartLegend content={<ChartLegendContent />} />
        </AreaChart>
      </ChartContainer>
      {empty ? (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          No activity recorded in this range yet.
        </p>
      ) : null}
    </div>
  )
}

const DEVICE_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']

/** Device split as a donut. */
export function DevicesDonut ({
  rows,
}: {
  rows: Array<{ name: string; visits: number }>
}) {
  const data = rows.map((r, i) => ({ ...r, fill: DEVICE_COLORS[i % DEVICE_COLORS.length] }))
  const config: ChartConfig = {
    visits: { label: 'Visits' },
    ...Object.fromEntries(data.map((d) => [d.name, { label: d.name[0]!.toUpperCase() + d.name.slice(1), color: d.fill }])),
  }
  const total = data.reduce((n, d) => n + d.visits, 0)

  return (
    <div className="relative">
      <ChartContainer config={config} className="mx-auto aspect-square h-48 w-full max-w-[12rem]">
        <PieChart>
          <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="name" />} />
          <Pie
            data={data}
            dataKey="visits"
            nameKey="name"
            innerRadius="62%"
            outerRadius="95%"
            strokeWidth={2}
            stroke="var(--card)"
            isAnimationActive={false}
          >
            {data.map((d) => <Cell key={d.name} fill={d.fill} />)}
          </Pie>
        </PieChart>
      </ChartContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">{total.toLocaleString('en-US')}</span>
        <span className="text-[11px] text-muted-foreground">visits</span>
      </div>
      <ul className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-1.5 capitalize">
            <span className="size-2 rounded-[2px]" style={{ backgroundColor: d.fill }} />
            {d.name} {total ? Math.round((d.visits / total) * 100) : 0}%
          </li>
        ))}
      </ul>
    </div>
  )
}

function truncate (value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

/** Horizontal bar chart for ranked lists (top pages, top clicks). */
export function RankedBars ({
  rows,
  metric,
  color = 'var(--chart-1)',
}: {
  rows: Array<{ name: string; full?: string; value: number }>
  metric: string
  color?: string
}) {
  const config = { value: { label: metric, color } } satisfies ChartConfig
  const height = Math.max(120, rows.length * 34 + 16)

  return (
    <ChartContainer config={config} className="aspect-auto w-full justify-start" style={{ height }}>
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 36 }}>
        <CartesianGrid horizontal={false} strokeDasharray="3 4" />
        <YAxis
          dataKey="name"
          type="category"
          tickLine={false}
          axisLine={false}
          width={120}
          tickFormatter={(v: string) => truncate(v, 18)}
        />
        <XAxis type="number" hide allowDecimals={false} />
        <ChartTooltip
          cursor={false}
          content={(
            <ChartTooltipContent
              hideLabel={false}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.full ?? payload?.[0]?.payload?.name ?? ''}
            />
          )}
        />
        <Bar dataKey="value" fill="var(--color-value)" radius={4} isAnimationActive={false}>
          <LabelList dataKey="value" position="right" className="fill-foreground" fontSize={11} />
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}
