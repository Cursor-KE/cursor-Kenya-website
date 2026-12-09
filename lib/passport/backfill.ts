import 'server-only'

import { getLumaApiKeyCalendarId, listLumaCalendarEvents, listLumaEventGuests } from '@/lib/luma/client'
import { selectBackfillEvents, selectCheckedInGuests } from '@/lib/passport/backfill-plan'
import { LUMA_CALENDAR_ALLOWLIST } from '@/lib/passport/config'
import { upsertCalendarEvent, upsertGuestWithTickets } from '@/lib/passport/luma-store'

export type PassportBackfillResult = {
  calendarId: string | null
  dryRun: boolean
  pastEventsListed: number
  skippedOnline: number
  inPersonEvents: number
  checkedInGuests: number
  tickets: number
  perEvent: Array<{ eventId: string; title: string; checkedIn: number }>
  skipped: string[]
}

/**
 * Loads stamps from history: every past in-person event on the allowlisted calendar, plus the guests
 * Luma recorded a check-in for. Everything is an upsert by Luma id, so it can be run again at any
 * time and never duplicates a stamp (stamps are computed from tickets, one per event per person).
 * It only writes `luma_*` tables. It does not create passport profiles, sessions or send email.
 */
export async function backfillPastEvents (options?: { dryRun?: boolean; now?: Date }): Promise<PassportBackfillResult> {
  const dryRun = options?.dryRun ?? false
  const now = options?.now ?? new Date()
  const result: PassportBackfillResult = {
    calendarId: null,
    dryRun,
    pastEventsListed: 0,
    skippedOnline: 0,
    inPersonEvents: 0,
    checkedInGuests: 0,
    tickets: 0,
    perEvent: [],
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

  const calendarId = await getLumaApiKeyCalendarId()
  if (!calendarId || !LUMA_CALENDAR_ALLOWLIST.includes(calendarId)) {
    result.skipped.push('luma-key-calendar-not-allowlisted')
    return result
  }
  result.calendarId = calendarId

  const past = await listLumaCalendarEvents({ before: now })
  result.pastEventsListed = past.length
  const events = selectBackfillEvents(past, { calendarId, now })
  result.inPersonEvents = events.length
  result.skippedOnline = past.length - events.length

  for (const event of events) {
    if (!event.id) continue
    const guests = selectCheckedInGuests(await listLumaEventGuests(event.id))
    result.perEvent.push({ eventId: event.id, title: event.name ?? '', checkedIn: guests.length })
    result.checkedInGuests += guests.length

    if (dryRun) {
      result.tickets += guests.reduce((sum, guest) => sum + (guest.event_tickets?.length ?? 0), 0)
      continue
    }
    await upsertCalendarEvent(event, calendarId)
    for (const guest of guests) {
      const { tickets } = await upsertGuestWithTickets(event.id, guest)
      result.tickets += tickets
    }
  }

  return result
}
