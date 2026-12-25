import 'server-only'

import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { lumaEvents, lumaGuests, lumaTickets } from '@/db/schema'
import type { LumaCalendarEventEntry, LumaGuestListEntry } from '@/lib/luma/client'
import { sanitizeGuestPayload } from '@/lib/passport/backfill-plan'
import { deriveCity, deriveTrack } from '@/lib/passport/eligibility'
import type { LumaEventStatus } from '@/lib/passport/sync-policy'

function asDate (value: string | null | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function passportSyncEventStatusSql () {
  // Calendar list payloads can lag behind webhooks, so sync must not resurrect canceled events.
  return sql<LumaEventStatus>`case when ${lumaEvents.status} = 'canceled' then ${lumaEvents.status} else excluded.status end`
}

function passportSyncTicketCheckInSql () {
  // Guest-list payloads are sparse; a missing check-in is not evidence that a stamp was lost.
  return sql<Date | null>`coalesce(excluded.checked_in_at, ${lumaTickets.checkedInAt})`
}

/** Upserts one calendar event by id. Safe to repeat. */
export async function upsertCalendarEvent (event: LumaCalendarEventEntry, calendarId: string): Promise<void> {
  if (!event.id || !event.name || !event.start_at || !event.url) return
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
        status: passportSyncEventStatusSql(),
        rawPayload: sql`excluded.raw_payload`,
        updatedAt: sql`excluded.updated_at`,
      },
    })
}

/** Upserts a guest and their tickets by Luma id. Safe to repeat: no row is ever added twice. */
export async function upsertGuestWithTickets (
  eventId: string,
  guest: LumaGuestListEntry,
): Promise<{ tickets: number }> {
  if (!guest.id) return { tickets: 0 }
  const email = (guest.user_email ?? guest.email ?? '').trim().toLowerCase() || null
  const values = {
    eventId,
    userId: guest.user_id ?? null,
    email,
    name: guest.user_name ?? null,
    firstName: guest.user_first_name ?? null,
    lastName: guest.user_last_name ?? null,
    approvalStatus: guest.approval_status ?? null,
    registeredAt: asDate(guest.registered_at ?? null),
    rawPayload: sanitizeGuestPayload(guest),
    updatedAt: new Date(),
  }
  await db
    .insert(lumaGuests)
    .values({ id: guest.id, ...values })
    .onConflictDoUpdate({ target: lumaGuests.id, set: values })

  let tickets = 0
  for (const ticket of guest.event_tickets ?? []) {
    if (!ticket.id) continue
    const ticketValues = {
      eventId,
      guestId: guest.id,
      ticketTypeId: ticket.event_ticket_type_id ?? null,
      name: ticket.name ?? null,
      amount: ticket.amount ?? null,
      currency: ticket.currency ?? null,
      checkedInAt: asDate(ticket.checked_in_at ?? null),
      rawPayload: ticket,
      updatedAt: new Date(),
    }
    await db
      .insert(lumaTickets)
      .values({ id: ticket.id, ...ticketValues })
      .onConflictDoUpdate({
        target: lumaTickets.id,
        set: {
          ...ticketValues,
          checkedInAt: passportSyncTicketCheckInSql(),
        },
      })
    tickets += 1
  }
  return { tickets }
}
