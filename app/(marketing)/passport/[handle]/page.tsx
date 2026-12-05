import { notFound } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { passportProfiles } from '@/db/schema'
import { normalizeHandle, publicPassportView } from '@/lib/passport/eligibility'
import { getStampsForEmail } from '@/lib/passport/stamps'
import { PassportPublicView } from '@/components/passport/passport-client'
import { PASSPORT_BRAND_LINE } from '@/lib/passport/config'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

function parseHandle (raw: string): string | null {
  const handle = normalizeHandle(decodeURIComponent(raw))
  return handle ? handle : null
}

export async function generateMetadata ({
  params,
}: {
  params: Promise<{ handle: string }>
}): Promise<Metadata> {
  const handle = parseHandle((await params).handle)
  if (!handle) return { title: 'Event passport' }
  return {
    title: `@${handle}`,
    description: `${PASSPORT_BRAND_LINE} event passport for @${handle}.`,
  }
}

export default async function PublicPassportPage ({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const handle = parseHandle((await params).handle)
  if (!handle) notFound()

  const [profile] = await db
    .select()
    .from(passportProfiles)
    .where(eq(passportProfiles.handle, handle))
    .limit(1)

  if (!profile) notFound()

  const stamps = await getStampsForEmail(profile.email)
  const view = publicPassportView(profile, stamps)
  if (!view) notFound()

  return (
    <PassportPublicView
      handle={view.handle}
      stamps={stamps.map((stamp) => ({
        eventId: stamp.eventId,
        title: stamp.title,
        startAt: stamp.startAt.toISOString(),
        city: stamp.city,
        track: stamp.track,
      }))}
    />
  )
}
