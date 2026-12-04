import { maskEmail } from '@/lib/passport/eligibility'
import { latestLumaDisplayName } from '@/lib/passport/profile-helpers'
import { getPassportProfile } from '@/lib/passport/session'
import { getStampsForEmail } from '@/lib/passport/stamps'
import { syncAllowlistedCalendars } from '@/lib/passport/sync'
import { PassportPrivateView, PassportSignInForm } from '@/components/passport/passport-client'

export const dynamic = 'force-dynamic'

export default async function PassportPage ({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const params = await searchParams
  const profile = await getPassportProfile()
  if (!profile) {
    const error = params.error === 'expired'
      ? 'That sign-in link is invalid or has expired. Request a new one.'
      : undefined
    return <PassportSignInForm message={error} />
  }

  try {
    await syncAllowlistedCalendars()
  } catch (error) {
    console.error('passport sync on page load failed', error)
  }

  const [stamps, lumaName] = await Promise.all([
    getStampsForEmail(profile.email),
    latestLumaDisplayName(profile.email),
  ])

  return (
    <PassportPrivateView
      handle={profile.handle}
      displayName={profile.displayName ?? lumaName}
      maskedEmail={maskEmail(profile.email)}
      isPublic={profile.isPublic}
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
