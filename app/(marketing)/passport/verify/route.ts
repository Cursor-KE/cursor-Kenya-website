import { and, eq, isNull } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/db'
import { passportMagicLinks } from '@/db/schema'
import { ensurePassportProfile } from '@/lib/passport/profile-helpers'
import { latestLumaDisplayName } from '@/lib/passport/profile-helpers'
import { getAppUrl } from '@/lib/passport/app-url'
import { createPassportSession } from '@/lib/passport/session'
import { hashOpaqueToken, isMagicLinkValid } from '@/lib/passport/tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET (request: Request) {
  const url = new URL(request.url)
  const token = url.searchParams.get('token') ?? ''
  const appUrl = getAppUrl()
  const fail = NextResponse.redirect(new URL('/passport?error=expired', appUrl))

  if (!token) return fail

  const tokenHash = hashOpaqueToken(token)
  const [record] = await db
    .select()
    .from(passportMagicLinks)
    .where(and(eq(passportMagicLinks.tokenHash, tokenHash), isNull(passportMagicLinks.usedAt)))
    .limit(1)

  if (!record || !isMagicLinkValid(record)) return fail

  await db
    .update(passportMagicLinks)
    .set({ usedAt: new Date() })
    .where(eq(passportMagicLinks.id, record.id))

  const displayName = await latestLumaDisplayName(record.email)
  const profile = await ensurePassportProfile(record.email, displayName)
  await createPassportSession(profile.id)

  const response = NextResponse.redirect(new URL('/passport', appUrl))
  return response
}
