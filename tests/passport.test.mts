import assert from 'node:assert/strict'
import test from 'node:test'
import {
  deriveCity,
  deriveTrack,
  eventQualifiesForStamp,
  isAllowlistedCalendar,
  isInPersonEvent,
  maskEmail,
  publicPassportView,
} from '../lib/passport/eligibility.ts'
import {
  hasRecordedCheckIn,
  sanitizeGuestPayload,
  selectBackfillEvents,
  selectCheckedInGuests,
} from '../lib/passport/backfill-plan.ts'
import { MAGIC_LINK_TTL_MS } from '../lib/passport/config.ts'
import {
  mergePassportSyncCheckIn,
  mergePassportSyncEventStatus,
} from '../lib/passport/sync-policy.ts'
import { hashOpaqueToken, isMagicLinkValid, magicLinkExpiry } from '../lib/passport/tokens.ts'

test('online Luma location types do not earn a stamp', () => {
  for (const locationType of ['meet', 'zoom', 'online', 'virtual', 'webinar']) {
    assert.equal(isInPersonEvent({ locationType, title: 'Grok Bot for Creators · Nairobi' }), false, locationType)
  }
  assert.equal(isInPersonEvent({
    locationType: 'meet',
    meetingUrl: 'https://meet.google.com/example',
    title: 'Grok Bot for Creators · Nairobi',
  }), false)
})

test('in-person offline events earn a stamp only when the calendar is allowlisted', () => {
  const offlineNairobi = {
    calendarId: 'cal-allowed',
    locationType: 'offline',
    city: 'Nairobi',
    title: 'Grok Bot for Designers · Nairobi',
  }
  assert.equal(isInPersonEvent(offlineNairobi), true)
  assert.equal(eventQualifiesForStamp(offlineNairobi, ['cal-allowed']), true)
  assert.equal(eventQualifiesForStamp(offlineNairobi, ['cal-other']), false)
})

test('an empty calendar allowlist awards no stamps', () => {
  const event = {
    calendarId: 'cal-anything',
    locationType: 'offline',
    city: 'Nairobi',
    title: 'Cursor Kenya Meetup',
  }
  assert.equal(isAllowlistedCalendar(event.calendarId, []), false)
  assert.equal(eventQualifiesForStamp(event, []), false)
})

test('a meeting URL plus a city is still treated as online when location type is missing', () => {
  const event = {
    calendarId: 'cal-allowed',
    locationType: null,
    meetingUrl: 'https://meet.google.com/example',
    city: 'Nairobi',
    title: 'Grok Bot for Creators · Nairobi',
  }
  assert.equal(isInPersonEvent(event), false)
  assert.equal(eventQualifiesForStamp(event, ['cal-allowed']), false)
})

test('unknown location types are excluded unless they have a place and no meeting URL', () => {
  assert.equal(isInPersonEvent({ locationType: null, meetingUrl: 'https://zoom.us/j/1' }), false)
  assert.equal(isInPersonEvent({ locationType: null, geoAddressJson: { city: 'Nakuru' } }), true)
  assert.equal(isInPersonEvent({ locationType: 'hybrid' }), false)
})

test('city and track are derived from Luma address and title when needed', () => {
  assert.equal(deriveCity({ geoAddressJson: { city: 'Nairobi City' } }), 'Nairobi')
  assert.equal(deriveCity({ title: 'Grok Bot for Engineers · Nakuru' }), 'Nakuru')
  assert.equal(deriveTrack({ title: 'Grok Bot for Designers · Nairobi' }), 'Designers')
  assert.equal(deriveTrack({ title: 'Cafe Cursor Mombasa' }), 'Cafe')
})

test('the public view is hidden until the attendee opts in and never includes email or name', () => {
  const stamps = [{
    eventId: 'evt-1',
    title: 'Grok Bot for Designers · Nairobi',
    startAt: '2026-12-10T13:00:00.000Z',
    city: 'Nairobi',
    track: 'Designers',
  }]

  assert.equal(publicPassportView({ isPublic: false, handle: 'wanjiru_builds' }, stamps), null)
  assert.equal(publicPassportView(null, stamps), null)

  const view = publicPassportView({ isPublic: true, handle: 'wanjiru_builds' }, stamps)
  assert.ok(view)
  assert.equal(view.handle, 'wanjiru_builds')
  assert.equal(view.stampCount, 1)
  assert.equal(view.stamps[0]?.city, 'Nairobi')
  const serialized = JSON.stringify(view)
  assert.equal(serialized.includes('email'), false)
  assert.equal(serialized.includes('Wanjiru'), false)
  assert.equal(serialized.includes('@gmail.com'), false)
})

test('magic-link tokens are rejected after expiry or once used', () => {
  const now = new Date('2026-12-04T18:00:00.000Z')
  const expiresAt = magicLinkExpiry(now, MAGIC_LINK_TTL_MS)
  assert.equal(expiresAt.getTime(), now.getTime() + MAGIC_LINK_TTL_MS)

  assert.equal(isMagicLinkValid({ expiresAt, usedAt: null }, now), true)
  assert.equal(isMagicLinkValid({ expiresAt, usedAt: null }, new Date(expiresAt.getTime() - 1)), true)
  assert.equal(isMagicLinkValid({ expiresAt, usedAt: null }, expiresAt), false)
  assert.equal(isMagicLinkValid({ expiresAt, usedAt: null }, new Date(expiresAt.getTime() + 1)), false)
  assert.equal(isMagicLinkValid({ expiresAt, usedAt: now }, now), false)
  assert.equal(isMagicLinkValid(null, now), false)
  assert.equal(hashOpaqueToken('alpha').length, 64)
  assert.notEqual(hashOpaqueToken('alpha'), hashOpaqueToken('beta'))
})

test('masked emails never reveal the local part past the first character', () => {
  assert.equal(maskEmail('Wanjiru@gmail.com'), 'w•••@gmail.com')
})

const BACKFILL_NOW = new Date('2026-12-09T09:00:00Z')
const CAL = 'cal-allowed'
const baseEvent = {
  name: 'Cursor Meetup · Nairobi',
  url: 'https://luma.com/x',
  platform: 'luma',
  access: 'manage',
  calendar_id: CAL,
  location_type: 'offline',
  geo_address_json: { city: 'Nairobi' },
}

test('backfill keeps past in-person events and drops online, future, foreign and duplicate ones', () => {
  const entries = [
    { ...baseEvent, id: 'evt-past-1', start_at: '2026-11-19T10:00:00Z' },
    { ...baseEvent, id: 'evt-past-1', start_at: '2026-11-19T10:00:00Z' },
    { ...baseEvent, id: 'evt-meet', start_at: '2026-10-01T10:00:00Z', location_type: 'meet' },
    { ...baseEvent, id: 'evt-zoom', start_at: '2026-10-02T10:00:00Z', location_type: 'zoom' },
    { ...baseEvent, id: 'evt-url', start_at: '2026-10-03T10:00:00Z', location_type: null, meeting_url: 'https://zoom.us/j/1' },
    { ...baseEvent, id: 'evt-future', start_at: '2026-12-10T10:00:00Z' },
    { ...baseEvent, id: 'evt-other-cal', start_at: '2026-09-01T10:00:00Z', calendar_id: 'cal-other' },
    { ...baseEvent, id: 'evt-external', start_at: '2026-09-02T10:00:00Z', platform: 'external' },
    { ...baseEvent, id: 'evt-view', start_at: '2026-09-03T10:00:00Z', access: 'view' },
    { ...baseEvent, id: 'evt-incomplete', start_at: undefined },
  ]
  const selected = selectBackfillEvents(entries, { calendarId: CAL, now: BACKFILL_NOW, allowlist: [CAL] })
  assert.deepEqual(selected.map((event) => event.id), ['evt-past-1'])
})

test('backfill selects nothing when the calendar is not allowlisted', () => {
  const entries = [{ ...baseEvent, id: 'evt-past-1', start_at: '2026-11-19T10:00:00Z' }]
  assert.equal(selectBackfillEvents(entries, { calendarId: CAL, now: BACKFILL_NOW, allowlist: [] }).length, 0)
})

test('only guests with a recorded ticket check-in get a stamp, once per guest', () => {
  const guests = [
    { id: 'g1', event_tickets: [{ id: 't1', checked_in_at: '2026-11-19T11:00:00Z' }] },
    { id: 'g1', event_tickets: [{ id: 't1', checked_in_at: '2026-11-19T11:00:00Z' }] },
    { id: 'g2', event_tickets: [{ id: 't2', checked_in_at: null }] },
    { id: 'g3', event_tickets: [] },
    { id: 'g4' },
    { id: 'g5', event_tickets: [{ id: 't5', checked_in_at: 'not-a-date' }] },
    { id: 'g6', event_tickets: [{ id: 't6a' }, { id: 't6b', checked_in_at: '2026-11-19T12:00:00Z' }] },
  ]
  assert.deepEqual(selectCheckedInGuests(guests).map((guest) => guest.id), ['g1', 'g6'])
  assert.equal(hasRecordedCheckIn(guests[2]), false)
})

test('passport sync preserves durable stamp eligibility fields from sparse Luma payloads', () => {
  const checkedInAt = new Date('2026-11-19T11:00:00Z')

  assert.equal(mergePassportSyncCheckIn(checkedInAt, null), checkedInAt)
  assert.equal(
    mergePassportSyncCheckIn(checkedInAt, new Date('2026-11-19T12:00:00Z'))?.toISOString(),
    '2026-11-19T12:00:00.000Z'
  )
  assert.equal(mergePassportSyncEventStatus('canceled', 'active'), 'canceled')
  assert.equal(mergePassportSyncEventStatus('active', 'active'), 'active')
})

test('stored guest payload drops contact and form answers', () => {
  const stored = sanitizeGuestPayload({
    id: 'g1',
    user_email: 'a@example.com',
    phone_number: '+254700000000',
    registration_answers: [{ answer: 'x' }],
    check_in_qr_code: 'qr',
    event_tickets: [],
  }) as Record<string, unknown>
  assert.equal(stored.id, 'g1')
  assert.equal(stored.user_email, 'a@example.com')
  for (const field of ['phone_number', 'registration_answers', 'check_in_qr_code']) {
    assert.equal(field in stored, false, field)
  }
})
