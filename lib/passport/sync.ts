import 'server-only'

import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { lumaEvents, lumaGuests, lumaTickets } from '@/db/schema'
import { listLumaCalendarEvents, listLumaEventGuests } from '@/lib/luma/client'
import { LUMA_CALENDAR_ALLOWLIST } from '@/lib/passport/config'
import { deriveCity, deriveTrack } from '@/lib/passport/eligibility'

export type PassportSyncResult = {
  calendars: number
  events: number
  guests: number
  tickets: number
  skipped: string[]
}

let lastSyncAt = 0
const SYNC_COOLDOWN_MS = 10 * 60 * 1000

function asDate (value: string | null | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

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

  for (const calendarId of LUMA_CALENDAR_ALLOWLIST) {
    result.calendars += 1
    const pages = await Promise.all([
      listLumaCalendarEvents({ calendarId, period: 'past' }),
      listLumaCalendarEvents({ calendarId, period: 'future' }),
    ])
    const seen = new Set<string>()
    const events = [...pages[0], ...pages[1]].filter((event) => {
      if (!event.id || seen.has(event.id)) return false
      seen.add(event.id)
      return event.platform !== 'external' && event.access === 'manage'
    })

    for (const event of events) {
      if (!event.id || !event.name || !event.start_at || !event.url) continue
      const eventLike = {
        calendarId: event.calendar_id ?? calendarId,
        locationType: event.location_type,
        meetingUrl: event.meeting_url,
        title: event.name,
        tags: event.tags,
        geoAddressJson: event.geo_address_json,
      }
      await db
        .insert(lumaEvents)
        .values({
          id: event.id,
          title: event.name,
          startAt: new Date(event.start_at),
          endAt: event.end_at ? new Date(event.end_at) : null,
          url: event.url,
          coverUrl: event.cover_url ?? null,
          calendarId: eventLike.calendarId,
          locationType: event.location_type ?? null,
          city: deriveCity(eventLike),
          track: deriveTrack(eventLike),
          meetingUrl: event.meeting_url ?? null,
          status: 'active',
          rawPayload: event,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: lumaEvents.id,
          set: {
            title: sql`excluded.title`,
            startAt: sql`excluded.start_at`,
            endAt: sql`excluded.end_at`,
            url: sql`excluded.url`,
            coverUrl: sql`excluded.cover_url`,
            calendarId: sql`coalesce(excluded.calendar_id, luma_events.calendar_id)`,
            locationType: sql`coalesce(excluded.location_type, luma_events.location_type)`,
            city: sql`coalesce(excluded.city, luma_events.city)`,
            track: sql`coalesce(excluded.track, luma_events.track)`,
            meetingUrl: sql`coalesce(excluded.meeting_url, luma_events.meeting_url)`,
            status: sql`excluded.status`,
            rawPayload: sql`excluded.raw_payload`,
            updatedAt: sql`excluded.updated_at`,
          },
        })
      result.events += 1

      const guests = await listLumaEventGuests(event.id)
      for (const guest of guests) {
        if (!guest.id) continue
        const email = (guest.user_email ?? guest.email ?? '').trim().toLowerCase() || null
        await db
          .insert(lumaGuests)
          .values({
            id: guest.id,
            eventId: event.id,
            userId: guest.user_id ?? null,
            email,
            name: guest.user_name ?? null,
            firstName: guest.user_first_name ?? null,
            lastName: guest.user_last_name ?? null,
            approvalStatus: guest.approval_status ?? null,
            registeredAt: asDate(guest.registered_at ?? null),
            rawPayload: guest,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: lumaGuests.id,
            set: {
              eventId: event.id,
              userId: guest.user_id ?? null,
              email,
              name: guest.user_name ?? null,
              firstName: guest.user_first_name ?? null,
              lastName: guest.user_last_name ?? null,
              approvalStatus: guest.approval_status ?? null,
              registeredAt: asDate(guest.registered_at ?? null),
              rawPayload: guest,
              updatedAt: new Date(),
            },
          })
        result.guests += 1

        for (const ticket of guest.event_tickets ?? []) {
          if (!ticket.id) continue
          await db
            .insert(lumaTickets)
            .values({
              id: ticket.id,
              eventId: event.id,
              guestId: guest.id,
              ticketTypeId: ticket.event_ticket_type_id ?? null,
              name: ticket.name ?? null,
              amount: ticket.amount ?? null,
              currency: ticket.currency ?? null,
              checkedInAt: asDate(ticket.checked_in_at ?? null),
              rawPayload: ticket,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: lumaTickets.id,
              set: {
                eventId: event.id,
                guestId: guest.id,
                ticketTypeId: ticket.event_ticket_type_id ?? null,
                name: ticket.name ?? null,
                amount: ticket.amount ?? null,
                currency: ticket.currency ?? null,
                checkedInAt: asDate(ticket.checked_in_at ?? null),
                rawPayload: ticket,
                updatedAt: new Date(),
              },
            })
          result.tickets += 1
        }
      }
    }
  }

  lastSyncAt = Date.now()
  return result
}
