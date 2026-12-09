import type { CommunityEvent } from '@/lib/luma/types'

/** Split events into upcoming (start after `now`) and past, each sorted for display. */
export function splitEventsByTime (events: CommunityEvent[], now: number) {
  const upcoming: CommunityEvent[] = []
  const past: CommunityEvent[] = []
  for (const e of events) {
    if (new Date(e.startAt).getTime() > now) upcoming.push(e)
    else past.push(e)
  }
  upcoming.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
  past.sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())
  return { upcoming, past }
}
