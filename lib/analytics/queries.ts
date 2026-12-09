import { sql } from 'drizzle-orm'
import { db } from '@/db'
import {
  fillSeries,
  rangeConfig,
  rangeStart,
  type AnalyticsRange,
  type SeriesPoint,
} from '@/lib/analytics/core'

export type AnalyticsSummary = {
  range: AnalyticsRange
  since: Date
  visits: number
  visitors: number
  sessions: number
  clicks: number
  series: SeriesPoint[]
  topPages: Array<{ path: string; views: number; visitors: number }>
  topClicks: Array<{ label: string; target: string | null; path: string; clicks: number }>
  topReferrers: Array<{ host: string; visits: number }>
  devices: Array<{ name: string; visits: number }>
  countries: Array<{ name: string; visits: number }>
}

const TABLE = sql.raw('analytics_events')

function rowsOf<T> (result: unknown): T[] {
  return Array.from(result as ArrayLike<T>)
}

/**
 * Aggregates the analytics_events table for the admin dashboard.
 * "Visitors" are daily-rotating hashes, so a person returning on another day counts again.
 */
export async function getAnalyticsSummary (
  range: AnalyticsRange,
  now = Date.now()
): Promise<AnalyticsSummary> {
  const { bucket } = rangeConfig(range)
  const since = new Date(rangeStart(range, now))
  const sinceSql = sql`${since.toISOString()}::timestamptz`
  const bucketSql = sql.raw(`'${bucket}'`)

  const [totals, series, pages, clicks, referrers, devices, countries] = await Promise.all([
    db.execute(sql`
      SELECT
        count(*) FILTER (WHERE type = 'pageview')::int AS visits,
        count(DISTINCT visitor_hash)::int AS visitors,
        count(DISTINCT session_id)::int AS sessions,
        count(*) FILTER (WHERE type = 'click')::int AS clicks
      FROM ${TABLE}
      WHERE created_at >= ${sinceSql}
    `),
    db.execute(sql`
      SELECT
        (extract(epoch FROM date_trunc(${bucketSql}, created_at AT TIME ZONE 'UTC')) * 1000)::float8 AS t,
        count(*) FILTER (WHERE type = 'pageview')::int AS views,
        count(*) FILTER (WHERE type = 'click')::int AS clicks
      FROM ${TABLE}
      WHERE created_at >= ${sinceSql}
      GROUP BY 1
      ORDER BY 1
    `),
    db.execute(sql`
      SELECT path, count(*)::int AS views, count(DISTINCT visitor_hash)::int AS visitors
      FROM ${TABLE}
      WHERE type = 'pageview' AND created_at >= ${sinceSql}
      GROUP BY path
      ORDER BY views DESC, path
      LIMIT 10
    `),
    db.execute(sql`
      SELECT label, target, path, count(*)::int AS clicks
      FROM ${TABLE}
      WHERE type = 'click' AND created_at >= ${sinceSql} AND label IS NOT NULL
      GROUP BY label, target, path
      ORDER BY clicks DESC, label
      LIMIT 10
    `),
    db.execute(sql`
      SELECT referrer_host AS host, count(*)::int AS visits
      FROM ${TABLE}
      WHERE type = 'pageview' AND created_at >= ${sinceSql} AND referrer_host IS NOT NULL
      GROUP BY referrer_host
      ORDER BY visits DESC, host
      LIMIT 10
    `),
    db.execute(sql`
      SELECT device_type AS name, count(*)::int AS visits
      FROM ${TABLE}
      WHERE type = 'pageview' AND created_at >= ${sinceSql}
      GROUP BY device_type
      ORDER BY visits DESC, name
    `),
    db.execute(sql`
      SELECT coalesce(country, 'Unknown') AS name, count(*)::int AS visits
      FROM ${TABLE}
      WHERE type = 'pageview' AND created_at >= ${sinceSql}
      GROUP BY 1
      ORDER BY visits DESC, name
      LIMIT 10
    `),
  ])

  const total = rowsOf<{ visits: number; visitors: number; sessions: number; clicks: number }>(totals)[0]

  return {
    range,
    since,
    visits: total?.visits ?? 0,
    visitors: total?.visitors ?? 0,
    sessions: total?.sessions ?? 0,
    clicks: total?.clicks ?? 0,
    series: fillSeries(
      rowsOf<{ t: number; views: number; clicks: number }>(series).map((r) => ({
        t: Number(r.t),
        views: Number(r.views),
        clicks: Number(r.clicks),
      })),
      range,
      now
    ),
    topPages: rowsOf(pages),
    topClicks: rowsOf(clicks),
    topReferrers: rowsOf(referrers),
    devices: rowsOf(devices),
    countries: rowsOf(countries),
  }
}
