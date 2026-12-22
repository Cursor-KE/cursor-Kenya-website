import { createHmac } from 'node:crypto'
import { z } from 'zod'

export const ANALYTICS_EVENT_TYPES = ['pageview', 'click'] as const
export type AnalyticsEventType = (typeof ANALYTICS_EVENT_TYPES)[number]
export type DeviceType = 'mobile' | 'tablet' | 'desktop'

/** Hard caps so a hostile client cannot bloat the table. */
export const MAX_BODY_CHARS = 2_000
export const MAX_BODY_BYTES = 8_192
export const MAX_PATH = 200
export const MAX_LABEL = 80
export const MAX_TARGET = 200

const BLOCKED_PREFIXES = ['/admin', '/api']

/** Strips query/hash and normalises the path. Returns null for paths we never track. */
export function normalizePath (raw: string): string | null {
  let path = raw.trim()
  if (!path.startsWith('/') || path.startsWith('//')) return null
  path = path.split('#')[0]!.split('?')[0]!
  if (path.length > 1) path = path.replace(/\/+$/, '')
  if (!path) path = '/'
  if (path.length > MAX_PATH) path = path.slice(0, MAX_PATH)
  const lower = path.toLowerCase()
  for (const prefix of BLOCKED_PREFIXES) {
    if (lower === prefix || lower.startsWith(`${prefix}/`)) return null
  }
  return path
}

/** Keeps only origin + pathname of a link target so query strings (tokens) are never stored. */
export function normalizeTarget (raw: string | undefined): string | null {
  if (!raw) return null
  const value = raw.trim()
  if (!value) return null
  try {
    if (/^(mailto|tel):/i.test(value)) {
      return value.split('?')[0]!.slice(0, MAX_TARGET)
    }
    if (value.startsWith('/')) return normalizePath(value) ?? null
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return `${url.origin}${url.pathname}`.replace(/\/+$/, '').slice(0, MAX_TARGET) || url.origin
  } catch {
    return null
  }
}

/** Referrer reduced to a bare host; empty string when absent or unparseable. */
export function referrerHost (raw: string | undefined, ownHost?: string | null): string | null {
  if (!raw) return null
  try {
    const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, '')
    if (!host) return null
    const own = ownHost?.toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '')
    if (own && host === own) return null
    return host.slice(0, 100)
  } catch {
    return null
  }
}

const collectSchema = z.object({
  type: z.enum(ANALYTICS_EVENT_TYPES),
  path: z.string().min(1).max(500),
  label: z.string().max(500).optional(),
  target: z.string().max(1000).optional(),
  ref: z.string().max(1000).optional(),
  sid: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/),
})

export type CollectPayload = {
  type: AnalyticsEventType
  path: string
  label: string | null
  target: string | null
  referrer: string | undefined
  sessionId: string
}

/** Validates and sanitises a raw beacon body. Returns null if it should be dropped. */
export function parseCollectPayload (body: string): CollectPayload | null {
  if (!body || body.length > MAX_BODY_CHARS) return null
  let json: unknown
  try {
    json = JSON.parse(body)
  } catch {
    return null
  }
  const parsed = collectSchema.safeParse(json)
  if (!parsed.success) return null
  const data = parsed.data
  const path = normalizePath(data.path)
  if (!path) return null

  let label: string | null = null
  if (data.type === 'click') {
    label = (data.label ?? '')
      .replace(/\(opens in a new tab\)/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_LABEL) || null
    if (!label) return null
  }

  return {
    type: data.type,
    path,
    label,
    target: data.type === 'click' ? normalizeTarget(data.target) : null,
    referrer: data.type === 'pageview' ? data.ref : undefined,
    sessionId: data.sid,
  }
}

/** Reads a beacon body without buffering an unbounded request in memory. */
export async function readCollectBody (request: Request): Promise<string | null> {
  const contentLength = request.headers.get('content-length')
  if (contentLength) {
    const parsed = Number(contentLength)
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_BODY_BYTES) return null
  }

  if (!request.body) return ''

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue

      received += value.byteLength
      if (received > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {})
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const bytes = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }

  const body = new TextDecoder().decode(bytes)
  return body.length > MAX_BODY_CHARS ? null : body
}

const BOT_PATTERN =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|uptime|curl|wget|python|node-fetch|axios|go-http|java\/|okhttp|libwww|scrapy|facebookexternalhit|embedly|whatsapp|telegram|discord|slack|pingdom|gtmetrix|phantom|puppeteer|playwright/i

export function isBotUserAgent (ua: string | null | undefined): boolean {
  if (!ua || ua.length < 10) return true
  return BOT_PATTERN.test(ua)
}

export function deviceTypeFromUserAgent (ua: string | null | undefined): DeviceType {
  const value = ua ?? ''
  if (/ipad|tablet|playbook|silk/i.test(value) || (/android/i.test(value) && !/mobile/i.test(value))) {
    return 'tablet'
  }
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(value)) return 'mobile'
  return 'desktop'
}

/** Two-letter ISO country from Vercel's geo header, else null. */
export function countryFromHeader (value: string | null | undefined): string | null {
  const code = value?.trim().toUpperCase()
  return code && /^[A-Z]{2}$/.test(code) ? code : null
}

export function dayKey (date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * Daily-rotating visitor id: HMAC(secret, ip | ua | utc-date). The same person
 * gets a different hash each day, and the raw IP is never stored.
 */
export function visitorHash (
  ip: string,
  userAgent: string,
  date: Date,
  secret: string
): string {
  return createHmac('sha256', secret)
    .update(`analytics-v1|${dayKey(date)}|${ip}|${userAgent}`)
    .digest('hex')
    .slice(0, 32)
}

export function analyticsSecret (): string {
  return process.env.BETTER_AUTH_SECRET ?? 'development-only-analytics-secret'
}

/**
 * Tiny in-memory sliding-window limiter (per server instance). It is a soft
 * guard against a single client spamming the endpoint, not a hard quota.
 */
export function createRateLimiter (limit: number, windowMs: number, maxKeys = 5_000) {
  const hits = new Map<string, number[]>()
  return function allow (key: string, now = Date.now()): boolean {
    const cutoff = now - windowMs
    const recent = (hits.get(key) ?? []).filter((t) => t > cutoff)
    if (recent.length >= limit) {
      hits.set(key, recent)
      return false
    }
    recent.push(now)
    hits.delete(key)
    hits.set(key, recent)
    if (hits.size > maxKeys) {
      const oldest = hits.keys().next().value
      if (oldest !== undefined) hits.delete(oldest)
    }
    return true
  }
}

export const ANALYTICS_RANGES = ['24h', '7d', '30d', '90d'] as const
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number]

export function parseRange (value: string | string[] | undefined): AnalyticsRange {
  const v = Array.isArray(value) ? value[0] : value
  return (ANALYTICS_RANGES as readonly string[]).includes(v ?? '') ? (v as AnalyticsRange) : '7d'
}

const HOUR = 3_600_000
const DAY = 24 * HOUR

export function rangeConfig (range: AnalyticsRange) {
  switch (range) {
    case '24h': return { ms: DAY, bucket: 'hour' as const, step: HOUR, label: 'Last 24 hours' }
    case '30d': return { ms: 30 * DAY, bucket: 'day' as const, step: DAY, label: 'Last 30 days' }
    case '90d': return { ms: 90 * DAY, bucket: 'day' as const, step: DAY, label: 'Last 90 days' }
    default: return { ms: 7 * DAY, bucket: 'day' as const, step: DAY, label: 'Last 7 days' }
  }
}

export type SeriesPoint = { t: number; views: number; clicks: number }

/** UTC start of the first chart bucket; totals use the same window so they match the chart. */
export function rangeStart (range: AnalyticsRange, now: number): number {
  const { ms, step } = rangeConfig(range)
  const end = Math.floor(now / step) * step
  return end - (Math.ceil(ms / step) - 1) * step
}

/**
 * Fills gaps so the chart has one point per bucket (the current bucket
 * included). `rows` hold bucket-start epoch milliseconds (UTC) and counts.
 */
export function fillSeries (
  rows: Array<{ t: number; views: number; clicks: number }>,
  range: AnalyticsRange,
  now: number
): SeriesPoint[] {
  const { ms, step } = rangeConfig(range)
  const start = rangeStart(range, now)
  const count = Math.ceil(ms / step)
  const byTime = new Map(rows.map((r) => [r.t, r]))
  const points: SeriesPoint[] = []
  for (let i = 0; i < count; i++) {
    const t = start + i * step
    const row = byTime.get(t)
    points.push({ t, views: row?.views ?? 0, clicks: row?.clicks ?? 0 })
  }
  return points
}
