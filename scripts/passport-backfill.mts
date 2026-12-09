/**
 * Loads event passport stamps from past in-person events on the allowlisted Luma calendar.
 *
 *   pnpm passport:backfill            write check-ins into the database (safe to re-run)
 *   pnpm passport:backfill --dry-run  only count; nothing is written
 *
 * Needs LUMA_API_KEY and DATABASE_URL in the environment (or in .env.local). Prints counts only,
 * never attendee names or emails.
 */
import { backfillPastEvents } from '../lib/passport/backfill.ts'

const dryRun = process.argv.includes('--dry-run')
const result = await backfillPastEvents({ dryRun })

console.log(JSON.stringify({
  mode: dryRun ? 'dry-run' : 'write',
  calendarId: result.calendarId,
  pastEventsListed: result.pastEventsListed,
  skippedOnlineOrOther: result.skippedOnline,
  inPersonEvents: result.inPersonEvents,
  checkedInGuests: result.checkedInGuests,
  tickets: result.tickets,
  skipped: result.skipped,
}, null, 2))
for (const row of result.perEvent) {
  console.log(`${row.eventId}\t${row.checkedIn} checked in\t${row.title}`)
}
process.exit(result.skipped.length > 0 ? 1 : 0)
