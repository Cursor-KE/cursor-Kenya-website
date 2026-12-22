import { nanoid } from 'nanoid'
import { db } from '@/db'
import { analyticsEvents } from '@/db/schema'
import {
  analyticsSecret,
  countryFromHeader,
  createRateLimiter,
  deviceTypeFromUserAgent,
  isBotUserAgent,
  parseCollectPayload,
  readCollectBody,
  referrerHost,
  visitorHash,
} from '@/lib/analytics/core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Per server instance: 60 events a minute per visitor. A soft guard, not a quota. */
const allow = createRateLimiter(60, 60_000)

const noContent = () => new Response(null, { status: 204 })

/**
 * Cookieless first-party analytics beacon. Always answers 204 so a tracking
 * failure (bad input, bot, DNT, DB down) never surfaces on the page.
 */
export async function POST (request: Request) {
  try {
    const headers = request.headers
    const userAgent = headers.get('user-agent') ?? ''

    if (headers.get('dnt') === '1' || headers.get('sec-gpc') === '1') return noContent()
    if (isBotUserAgent(userAgent)) return noContent()

    const host = headers.get('x-forwarded-host') ?? headers.get('host')
    const origin = headers.get('origin')
    if (origin) {
      try {
        if (new URL(origin).host !== host) return noContent()
      } catch {
        return noContent()
      }
    }

    const body = await readCollectBody(request)
    if (body == null) return noContent()

    const payload = parseCollectPayload(body)
    if (!payload) return noContent()

    const ip =
      headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ??
      headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      headers.get('x-real-ip') ??
      'unknown'
    const now = new Date()
    const hash = visitorHash(ip, userAgent, now, analyticsSecret())
    if (!allow(hash)) return noContent()

    await db.insert(analyticsEvents).values({
      id: nanoid(),
      type: payload.type,
      path: payload.path,
      label: payload.label,
      target: payload.target,
      referrerHost: referrerHost(payload.referrer, host),
      visitorHash: hash,
      sessionId: payload.sessionId,
      deviceType: deviceTypeFromUserAgent(userAgent),
      country: countryFromHeader(headers.get('x-vercel-ip-country')),
      createdAt: now,
    })
  } catch {
    // Analytics must never break the site.
  }
  return noContent()
}
