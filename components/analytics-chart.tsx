import type { SeriesPoint } from '@/lib/analytics/core'

const W = 800
const H = 220
const PAD = { top: 12, right: 8, bottom: 4, left: 8 }

function niceMax (value: number): number {
  if (value <= 5) return 5
  const pow = 10 ** Math.floor(Math.log10(value))
  const n = value / pow
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow
}

/** Dependency-free SVG chart: visits as bars, clicks as a line. Server-rendered. */
export function AnalyticsChart ({
  series,
  hourly,
}: {
  series: SeriesPoint[]
  hourly: boolean
}) {
  const max = niceMax(Math.max(1, ...series.map((p) => Math.max(p.views, p.clicks))))
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const slot = innerW / series.length
  const barW = Math.max(2, slot * 0.62)
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH
  const x = (i: number) => PAD.left + slot * i + slot / 2

  const linePoints = series.map((p, i) => `${x(i).toFixed(1)},${y(p.clicks).toFixed(1)}`).join(' ')
  const fmt = new Intl.DateTimeFormat('en-US', hourly
    ? { month: 'short', day: 'numeric', hour: 'numeric', timeZone: 'UTC' }
    : { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const tick = new Intl.DateTimeFormat('en-US', hourly
    ? { hour: 'numeric', timeZone: 'UTC' }
    : { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const labelEvery = Math.max(1, Math.ceil(series.length / 8))
  const total = series.reduce((n, p) => n + p.views + p.clicks, 0)

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="Visits and clicks over time"
          className="h-56 w-full"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <line
              key={f}
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(max * f)}
              y2={y(max * f)}
              className="stroke-border"
              strokeWidth={1}
              strokeDasharray={f === 0 ? undefined : '3 4'}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {series.map((p, i) => (
            <rect
              key={p.t}
              x={x(i) - barW / 2}
              y={y(p.views)}
              width={barW}
              height={Math.max(0, PAD.top + innerH - y(p.views))}
              rx={1.5}
              className="fill-primary/80"
            >
              <title>{`${fmt.format(p.t)} UTC: ${p.views} visits, ${p.clicks} clicks`}</title>
            </rect>
          ))}
          <polyline
            points={linePoints}
            fill="none"
            className="stroke-sky-400"
            strokeWidth={2}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span className="pointer-events-none absolute left-1 top-0 text-[10px] tabular-nums text-muted-foreground">
          {max}
        </span>
        {total === 0 ? (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            No activity recorded in this range yet.
          </p>
        ) : null}
      </div>
      <div className="flex justify-between px-1 text-[10px] tabular-nums text-muted-foreground">
        {series.map((p, i) => (
          <span key={p.t} className={i % labelEvery === 0 ? '' : 'invisible'}>
            {tick.format(p.t)}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary/80" /> Visits
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-sky-400" /> Clicks
        </span>
        <span className="ml-auto">Times in UTC</span>
      </div>
    </div>
  )
}
