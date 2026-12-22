import assert from 'node:assert/strict'
import test from 'node:test'
import {
  countryFromHeader,
  createRateLimiter,
  deviceTypeFromUserAgent,
  fillSeries,
  isBotUserAgent,
  MAX_BODY_BYTES,
  normalizePath,
  normalizeTarget,
  parseCollectPayload,
  parseRange,
  readCollectBody,
  rangeStart,
  referrerHost,
  visitorHash,
} from '@/lib/analytics/core'

const SID = 'abcdef0123456789'

test('normalizePath strips query/hash and blocks admin and api paths', () => {
  assert.equal(normalizePath('/events/?token=secret#top'), '/events')
  assert.equal(normalizePath('/'), '/')
  assert.equal(normalizePath('/admin'), null)
  assert.equal(normalizePath('/Admin/analytics'), null)
  assert.equal(normalizePath('/api/analytics/collect'), null)
  assert.equal(normalizePath('//evil.com'), null)
  assert.equal(normalizePath('events'), null)
  assert.equal(normalizePath('/administrators'), '/administrators')
})

test('normalizeTarget keeps only origin and path', () => {
  assert.equal(normalizeTarget('https://lu.ma/spacexaikenya?utm=1#x'), 'https://lu.ma/spacexaikenya')
  assert.equal(normalizeTarget('mailto:hi@example.com?subject=x'), 'mailto:hi@example.com')
  assert.equal(normalizeTarget('javascript:alert(1)'), null)
  assert.equal(normalizeTarget('/passport?x=1'), '/passport')
  assert.equal(normalizeTarget(undefined), null)
})

test('parseCollectPayload validates and caps input', () => {
  const ok = parseCollectPayload(JSON.stringify({ type: 'pageview', path: '/about?x=1', ref: 'https://google.com/search?q=a', sid: SID }))
  assert.deepEqual(ok, {
    type: 'pageview', path: '/about', label: null, target: null,
    referrer: 'https://google.com/search?q=a', sessionId: SID,
  })

  const click = parseCollectPayload(JSON.stringify({
    type: 'click', path: '/', label: `  RSVP \n now ${'x'.repeat(300)}`, target: 'https://lu.ma/e/abc?ref=1', sid: SID,
  }))
  assert.ok(click)
  assert.equal(click.label?.length, 80)
  assert.ok(click.label?.startsWith('RSVP now xxx'))
  assert.equal(click.target, 'https://lu.ma/e/abc')

  const newTab = parseCollectPayload(JSON.stringify({ type: 'click', path: '/', label: 'Apply to speak(opens in a new tab)', sid: SID }))
  assert.equal(newTab?.label, 'Apply to speak')

  assert.equal(parseCollectPayload('not json'), null)
  assert.equal(parseCollectPayload(''), null)
  assert.equal(parseCollectPayload(JSON.stringify({ type: 'other', path: '/', sid: SID })), null)
  assert.equal(parseCollectPayload(JSON.stringify({ type: 'pageview', path: '/admin/users', sid: SID })), null)
  assert.equal(parseCollectPayload(JSON.stringify({ type: 'pageview', path: '/', sid: 'bad sid!' })), null)
  assert.equal(parseCollectPayload(JSON.stringify({ type: 'click', path: '/', sid: SID })), null)
  assert.equal(parseCollectPayload('x'.repeat(5000)), null)
})

test('readCollectBody accepts small bodies and drops oversized bodies', async () => {
  const body = JSON.stringify({ type: 'pageview', path: '/', sid: SID })
  const ok = new Request('http://localhost/api/analytics/collect', { method: 'POST', body })
  assert.equal(await readCollectBody(ok), body)

  const tooLarge = new Request('http://localhost/api/analytics/collect', {
    method: 'POST',
    body: 'x'.repeat(MAX_BODY_BYTES + 1),
  })
  assert.equal(await readCollectBody(tooLarge), null)

  const badLength = new Request('http://localhost/api/analytics/collect', {
    method: 'POST',
    headers: { 'content-length': String(MAX_BODY_BYTES + 1) },
    body,
  })
  assert.equal(await readCollectBody(badLength), null)
})

test('bots, devices, country and referrer parsing', () => {
  assert.equal(isBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), true)
  assert.equal(isBotUserAgent('curl/8.0'), true)
  assert.equal(isBotUserAgent(''), true)
  assert.equal(isBotUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'), false)

  assert.equal(deviceTypeFromUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), 'mobile')
  assert.equal(deviceTypeFromUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36'), 'mobile')
  assert.equal(deviceTypeFromUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), 'tablet')
  assert.equal(deviceTypeFromUserAgent('Mozilla/5.0 (X11; Linux x86_64) Chrome/120'), 'desktop')

  assert.equal(countryFromHeader('ke'), 'KE')
  assert.equal(countryFromHeader('XYZ'), null)
  assert.equal(countryFromHeader(null), null)

  assert.equal(referrerHost('https://www.google.com/search?q=x'), 'google.com')
  assert.equal(referrerHost('https://cursorkenya.com/events', 'cursorkenya.com'), null)
  assert.equal(referrerHost('garbage'), null)
})

test('visitorHash rotates daily, depends on ip and ua, and hides the ip', () => {
  const d1 = new Date('2026-12-09T08:00:00Z')
  const d1b = new Date('2026-12-09T23:00:00Z')
  const d2 = new Date('2026-12-10T08:00:00Z')
  const a = visitorHash('1.2.3.4', 'UA', d1, 'secret')
  assert.equal(a, visitorHash('1.2.3.4', 'UA', d1b, 'secret'))
  assert.notEqual(a, visitorHash('1.2.3.4', 'UA', d2, 'secret'))
  assert.notEqual(a, visitorHash('1.2.3.5', 'UA', d1, 'secret'))
  assert.notEqual(a, visitorHash('1.2.3.4', 'UA2', d1, 'secret'))
  assert.notEqual(a, visitorHash('1.2.3.4', 'UA', d1, 'other'))
  assert.match(a, /^[0-9a-f]{32}$/)
  assert.ok(!a.includes('1.2.3.4'))
})

test('rate limiter allows a burst then blocks until the window passes', () => {
  const allow = createRateLimiter(3, 1000)
  assert.deepEqual([1, 2, 3, 4].map(() => allow('k', 0)), [true, true, true, false])
  assert.equal(allow('other', 0), true)
  assert.equal(allow('k', 1001), true)
})

test('parseRange defaults to 7d and fillSeries yields one point per bucket', () => {
  assert.equal(parseRange(undefined), '7d')
  assert.equal(parseRange('nope'), '7d')
  assert.equal(parseRange('90d'), '90d')

  const now = Date.parse('2026-12-09T15:30:00Z')
  const day = Date.parse('2026-12-09T00:00:00Z')
  const series = fillSeries([{ t: day, views: 5, clicks: 2 }, { t: day - 86_400_000, views: 1, clicks: 0 }], '7d', now)
  assert.equal(series.length, 7)
  assert.equal(series[6]!.t, day)
  assert.equal(rangeStart('7d', now), day - 6 * 86_400_000)
  assert.deepEqual(series[6], { t: day, views: 5, clicks: 2 })
  assert.deepEqual(series[5], { t: day - 86_400_000, views: 1, clicks: 0 })
  assert.deepEqual(series[0], { t: day - 6 * 86_400_000, views: 0, clicks: 0 })

  assert.equal(fillSeries([], '24h', now).length, 24)
  assert.equal(fillSeries([], '90d', now).length, 90)
})
