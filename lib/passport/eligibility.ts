import { HANDLE_PATTERN, LUMA_CALENDAR_ALLOWLIST } from '@/lib/passport/config'

export const ONLINE_LOCATION_TYPES = new Set([
  'meet',
  'zoom',
  'online',
  'virtual',
  'webinar',
])

export const IN_PERSON_LOCATION_TYPES = new Set([
  'offline',
  'in_person',
  'in-person',
  'inperson',
])

export type LumaEventLike = {
  calendarId?: string | null
  locationType?: string | null
  meetingUrl?: string | null
  city?: string | null
  title?: string | null
  name?: string | null
  tags?: Array<string | { name?: string | null }> | null
  geoAddressJson?: {
    city?: string | null
    region?: string | null
    full_address?: string | null
    address?: string | null
  } | null
}

function normalizeLocationType (value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function hasPhysicalAddress (event: LumaEventLike): boolean {
  const geo = event.geoAddressJson
  return Boolean(
    event.city?.trim()
    || geo?.city?.trim()
    || geo?.full_address?.trim()
    || geo?.address?.trim()
  )
}

/** True only for in-person Luma events. Online and unknown events do not earn stamps. */
export function isInPersonEvent (event: LumaEventLike): boolean {
  const locationType = normalizeLocationType(event.locationType)
  if (IN_PERSON_LOCATION_TYPES.has(locationType)) return true
  if (ONLINE_LOCATION_TYPES.has(locationType)) return false

  if (!locationType) {
    const hasPlace = hasPhysicalAddress(event)
    const hasMeetingUrl = Boolean(event.meetingUrl)
    return hasPlace && !hasMeetingUrl
  }

  return false
}

export function isAllowlistedCalendar (
  calendarId: string | null | undefined,
  allowlist: readonly string[] = LUMA_CALENDAR_ALLOWLIST,
): boolean {
  if (allowlist.length === 0) return false
  const id = calendarId?.trim()
  if (!id) return false
  return allowlist.includes(id)
}

/** An event earns a stamp only when its calendar is allowlisted and it is in-person. */
export function eventQualifiesForStamp (
  event: LumaEventLike,
  allowlist: readonly string[] = LUMA_CALENDAR_ALLOWLIST,
): boolean {
  return isAllowlistedCalendar(event.calendarId, allowlist) && isInPersonEvent(event)
}

function eventTitle (event: LumaEventLike): string {
  return (event.title ?? event.name ?? '').trim()
}

function normalizeCityName (value: string): string {
  const trimmed = value.trim()
  if (/^nairobi city$/i.test(trimmed)) return 'Nairobi'
  return trimmed
}

const TITLE_CITY_SUFFIX = /\s+·\s+([^·]+)$/

export function deriveCity (event: LumaEventLike): string | null {
  const fromColumn = event.city?.trim()
  if (fromColumn) return normalizeCityName(fromColumn)

  const geoCity = event.geoAddressJson?.city?.trim()
  if (geoCity) return normalizeCityName(geoCity)

  const title = eventTitle(event)
  const suffix = title.match(TITLE_CITY_SUFFIX)?.[1]?.trim()
  if (suffix && !ONLINE_LOCATION_TYPES.has(suffix.toLowerCase())) {
    return normalizeCityName(suffix)
  }

  return null
}

function tagNames (event: LumaEventLike): string[] {
  return (event.tags ?? [])
    .map((tag) => (typeof tag === 'string' ? tag : tag?.name ?? ''))
    .map((name) => name.trim())
    .filter(Boolean)
}

const TITLE_TRACK = /\bfor\s+([A-Za-z][A-Za-z0-9&/ -]{1,40})(?:\s+·|\s*$)/i

export function deriveTrack (event: LumaEventLike): string {
  const title = eventTitle(event)

  const fromTitle = title.match(TITLE_TRACK)?.[1]?.trim()
  if (fromTitle) return fromTitle.replace(/\s+/g, ' ')

  for (const name of tagNames(event)) {
    if (/meetup|cafe/i.test(name)) continue
    return name.replace(/\b\w/g, (char) => char.toUpperCase())
  }

  if (/build\s*night/i.test(title)) return 'Builders'
  if (/buildathon|hackathon|hack\b/i.test(title)) return 'Builders'
  if (/workshop/i.test(title)) return 'Workshop'
  if (/cafe cursor/i.test(title)) return 'Cafe'
  if (/meetup/i.test(title)) return 'Meetup'
  return 'Meetup'
}

export function normalizeEmail (email: string): string {
  return email.trim().toLowerCase()
}

export function maskEmail (email: string): string {
  const normalized = normalizeEmail(email)
  const at = normalized.indexOf('@')
  if (at <= 0) return '•••'
  const local = normalized.slice(0, at)
  const domain = normalized.slice(at)
  return `${local.slice(0, 1)}•••${domain}`
}

export function normalizeHandle (raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase()
}

export function isValidHandle (raw: string): boolean {
  return HANDLE_PATTERN.test(normalizeHandle(raw))
}

export function suggestHandle (email: string): string {
  const local = normalizeEmail(email).split('@')[0] ?? 'guest'
  const slug = local.replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24)
  return slug.length >= 3 ? slug : `guest_${slug}`.slice(0, 30)
}

export function maskDisplayName (name: string | null | undefined): string | null {
  const trimmed = name?.trim()
  if (!trimmed) return null
  const parts = trimmed.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0] ?? null
  const first = parts[0] ?? ''
  const lastInitial = (parts[parts.length - 1] ?? '').slice(0, 1)
  return lastInitial ? `${first} ${lastInitial}.` : first
}

export function formatStampDate (value: Date | string, timeZone = 'Africa/Nairobi'): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(date)
}

export type PassportProfileLike = {
  isPublic: boolean
  handle: string
}

export type StampLike = {
  eventId: string
  title: string
  startAt: Date | string
  city: string | null
  track: string
}

/** Public view payload. Returns null when the attendee has not opted in. Never includes email or name. */
export function publicPassportView (
  profile: PassportProfileLike | null | undefined,
  stamps: StampLike[],
): { handle: string; stampCount: number; stamps: Array<{ eventId: string; title: string; date: string; city: string | null; track: string; index: number }> } | null {
  if (!profile?.isPublic) return null
  return {
    handle: profile.handle,
    stampCount: stamps.length,
    stamps: stamps.map((stamp, index) => ({
      eventId: stamp.eventId,
      title: stamp.title,
      date: formatStampDate(stamp.startAt),
      city: stamp.city,
      track: stamp.track,
      index: index + 1,
    })),
  }
}

export function stampsToNextReward (stampCount: number, required: number): number {
  return Math.max(0, required - stampCount)
}

export function rewardProgress (stampCount: number, required: number): number {
  if (required <= 0) return 1
  return Math.min(1, stampCount / required)
}
