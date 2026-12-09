import 'server-only'

import { getLumaApiKeyCalendarId, listLumaCalendarEvents, listLumaEventGuests } from '@/lib/luma/client'
import { LUMA_CALENDAR_ALLOWLIST } from '@/lib/passport/config'
import { isInPersonEvent } from '@/lib/passport/eligibility'
import { upsertCalendarEvent, upsertGuestWithTickets } from '@/lib/passport/luma-store'

export type PassportSyncResult = {
  calendars: number
  events: number
  guests: number
  tickets: number
  skipped: string[]
}

let lastSyncAt = 0
const SYNC_COOLDOWN_MS = 10 * 60 * 1000
/** Live sync only looks at events that start from this far back; older ones come from the backfill. */
const RECENT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

/**
 * Light sync run when someone opens the passport or asks for a sign-in link. It refreshes recent and
 * upcoming in-person events of the allowlisted calendar. History is loaded by `backfillPastEvents`.
 */
export async function syncAllowlistedCalendars (options?: { force?: boolean }): Promise<PassportSyncResult> {
  const result: PassportSyncResult = {
    calendars: 0,
    events: 0,
    guests: 0,
    tickets: 0,
    skipped: [],
  }

  if (LUMA_CALENDAR_ALLOWLIST.length === 0) {
    result.skipped.push('allowlist-empty')
    return result
  }

  if (!process.env.LUMA_API_KEY) {
    result.skipped.push('missing-luma-api-key')
    return result
  }

  const now = Date.now()
  if (!options?.force && lastSyncAt !== 0 && now - lastSyncAt < SYNC_COOLDOWN_MS) {
    result.skipped.push('cooldown')
    return result
  }

  // The Luma key is scoped to one calendar. Only sync when it is an allowlisted one.
  const keyCalendarId = await getLumaApiKeyCalendarId()
  if (!keyCalendarId || !LUMA_CALENDAR_ALLOWLIST.includes(keyCalendarId)) {
    result.skipped.push('luma-key-calendar-not-allowlisted')
    return result
  }

  result.calendars += 1
  const entries = await listLumaCalendarEvents({ after: new Date(now - RECENT_WINDOW_MS) })
  const seen = new Set<string>()

  for (const event of entries) {
    if (!event.id || seen.has(event.id)) continue
    seen.add(event.id)
    if (event.platform === 'external' || (event.access && event.access !== 'manage')) continue
    if ((event.calendar_id ?? keyCalendarId) !== keyCalendarId) continue

    await upsertCalendarEvent(event, keyCalendarId)
    result.events += 1

    // Online events never earn a stamp, so their guest lists are not needed.
    const inPerson = isInPersonEvent({
      locationType: event.location_type,
      meetingUrl: event.meeting_url,
      title: event.name,
      tags: event.tags,
      geoAddressJson: event.geo_address_json,
    })
    if (!inPerson || !event.id) continue

    for (const guest of await listLumaEventGuests(event.id)) {
      if (!guest.id) continue
      const { tickets } = await upsertGuestWithTickets(event.id, guest)
      result.guests += 1
      result.tickets += tickets
    }
  }

  lastSyncAt = Date.now()
  return result
}
