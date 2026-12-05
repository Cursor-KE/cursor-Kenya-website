import 'server-only'

import { and, desc, eq, isNotNull, sql } from 'drizzle-orm'
import { db } from '@/db'
import { lumaEvents, lumaGuests, lumaTickets } from '@/db/schema'
import { LUMA_CALENDAR_ALLOWLIST } from '@/lib/passport/config'
import {
  deriveCity,
  deriveTrack,
  eventQualifiesForStamp,
  normalizeEmail,
} from '@/lib/passport/eligibility'

export type PassportStamp = {
  eventId: string
  title: string
  startAt: Date
  city: string | null
  track: string
  checkedInAt: Date
}

/** Stamps are earned from a ticket-level Luma check-in on a qualifying in-person event. */
export async function getStampsForEmail (email: string): Promise<PassportStamp[]> {
  const normalized = normalizeEmail(email)
  if (!normalized || LUMA_CALENDAR_ALLOWLIST.length === 0) return []

  const rows = await db
    .select({
      eventId: lumaEvents.id,
      title: lumaEvents.title,
      startAt: lumaEvents.startAt,
      city: lumaEvents.city,
      track: lumaEvents.track,
      calendarId: lumaEvents.calendarId,
      locationType: lumaEvents.locationType,
      meetingUrl: lumaEvents.meetingUrl,
      checkedInAt: sql<Date>`min(${lumaTickets.checkedInAt})`.as('checked_in_at'),
    })
    .from(lumaTickets)
    .innerJoin(lumaGuests, eq(lumaGuests.id, lumaTickets.guestId))
    .innerJoin(lumaEvents, eq(lumaEvents.id, lumaTickets.eventId))
    .where(and(
      eq(sql`lower(${lumaGuests.email})`, normalized),
      isNotNull(lumaTickets.checkedInAt),
      eq(lumaEvents.status, 'active'),
    ))
    .groupBy(
      lumaEvents.id,
      lumaEvents.title,
      lumaEvents.startAt,
      lumaEvents.city,
      lumaEvents.track,
      lumaEvents.calendarId,
      lumaEvents.locationType,
      lumaEvents.meetingUrl,
    )
    .orderBy(desc(lumaEvents.startAt))

  return rows
    .filter((row) => eventQualifiesForStamp({
      calendarId: row.calendarId,
      locationType: row.locationType,
      meetingUrl: row.meetingUrl,
      title: row.title,
      city: row.city,
    }))
    .map((row) => ({
      eventId: row.eventId,
      title: row.title,
      startAt: row.startAt,
      city: row.city ?? deriveCity({ title: row.title, city: row.city }),
      track: row.track || deriveTrack({ title: row.title }),
      checkedInAt: row.checkedInAt,
    }))
}
