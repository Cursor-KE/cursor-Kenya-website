import assert from 'node:assert/strict'
import test from 'node:test'
import { splitEventsByTime } from '@/lib/luma/split-events'
import type { CommunityEvent } from '@/lib/luma/types'

function ev (id: string, startAt: string): CommunityEvent {
  return { id, title: id, startAt, endAt: null, url: 'https://lu.ma/' + id, coverUrl: null }
}

test('splitEventsByTime uses the given now, not epoch', () => {
  const now = Date.parse('2026-12-09T12:00:00Z')
  const events = [
    ev('old-1', '2026-01-10T10:00:00Z'),
    ev('future-late', '2026-12-20T10:00:00Z'),
    ev('old-2', '2026-06-10T10:00:00Z'),
    ev('future-soon', '2026-12-10T10:00:00Z'),
    ev('exactly-now', '2026-12-09T12:00:00Z')
  ]
  const { upcoming, past } = splitEventsByTime(events, now)
  assert.deepEqual(upcoming.map((e) => e.id), ['future-soon', 'future-late'])
  assert.deepEqual(past.map((e) => e.id), ['exactly-now', 'old-2', 'old-1'])
})
