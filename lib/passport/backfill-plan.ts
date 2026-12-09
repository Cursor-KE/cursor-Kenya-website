import { eventQualifiesForStamp } from '@/lib/passport/eligibility'

/**
 * Pure helpers for the past-event backfill. They hold the decisions (which events, which guests)
 * so they can be unit tested without Luma or a database.
 */

type CalendarEventEntry = {
  id?: string
  name?: string
  start_at?: string
  url?: string
  calendar_id?: string | null
  location_type?: string | null
  meeting_url?: string | null
  platform?: string
  access?: string
  tags?: Array<string | { name?: string | null }> | null
  geo_address_json?: {
    city?: string | null
    region?: string | null
    full_address?: string | null
    address?: string | null
  } | null
}

type GuestEntry = {
  id?: string
  event_tickets?: Array<{ id?: string; checked_in_at?: string | null }>
}

/**
 * Past, in-person events that belong to the allowlisted calendar. Online events (Meet, Zoom,
 * meeting URL) and events managed elsewhere are dropped, and duplicates collapse by id.
 */
export function selectBackfillEvents<T extends CalendarEventEntry> (
  entries: T[],
  options: { calendarId: string; now: Date; allowlist?: readonly string[] },
): T[] {
  const seen = new Set<string>()
  const selected: T[] = []
  for (const entry of entries) {
    if (!entry.id || !entry.name || !entry.start_at || !entry.url) continue
    if (seen.has(entry.id)) continue
    seen.add(entry.id)
    if (entry.platform === 'external') continue
    if (entry.access && entry.access !== 'manage') continue
    const startsAt = new Date(entry.start_at)
    if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() >= options.now.getTime()) continue
    const calendarId = entry.calendar_id ?? options.calendarId
    if (calendarId !== options.calendarId) continue
    const qualifies = eventQualifiesForStamp({
      calendarId,
      locationType: entry.location_type,
      meetingUrl: entry.meeting_url,
      title: entry.name,
      tags: entry.tags,
      geoAddressJson: entry.geo_address_json,
    }, options.allowlist)
    if (qualifies) selected.push(entry)
  }
  return selected
}

/** A guest earned a stamp for the event only if one of their tickets has a recorded check-in. */
export function hasRecordedCheckIn (guest: GuestEntry): boolean {
  return (guest.event_tickets ?? []).some((ticket) => {
    if (!ticket.checked_in_at) return false
    return !Number.isNaN(new Date(ticket.checked_in_at).getTime())
  })
}

export function selectCheckedInGuests<T extends GuestEntry> (guests: T[]): T[] {
  const seen = new Set<string>()
  return guests.filter((guest) => {
    if (!guest.id || seen.has(guest.id) || !hasRecordedCheckIn(guest)) return false
    seen.add(guest.id)
    return true
  })
}

const PRIVATE_GUEST_FIELDS = [
  'phone_number',
  'registration_answers',
  'check_in_qr_code',
  'eth_address',
  'solana_address',
  'attribution_params',
  'utm_source',
] as const

/** Drops contact and registration-form fields the passport never reads before a guest is stored. */
export function sanitizeGuestPayload<T extends object> (guest: T): Partial<T> {
  const copy: Record<string, unknown> = { ...(guest as Record<string, unknown>) }
  for (const field of PRIVATE_GUEST_FIELDS) delete copy[field]
  return copy as Partial<T>
}
