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
import { MAGIC_LINK_TTL_MS } from '../lib/passport/config.ts'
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
