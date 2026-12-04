'use server'

import { and, eq } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { lumaGuests, passportMagicLinks, passportProfiles } from '@/db/schema'
import { sendEmail } from '@/lib/email/nodemailer'
import { getAppUrl } from '@/lib/passport/app-url'
import { GENERIC_MAGIC_LINK_MESSAGE } from '@/lib/passport/config'
import { isValidHandle, normalizeEmail, normalizeHandle } from '@/lib/passport/eligibility'
import { clearPassportSession, getPassportProfile } from '@/lib/passport/session'
import { generateOpaqueToken, hashOpaqueToken, magicLinkExpiry } from '@/lib/passport/tokens'
import { syncAllowlistedCalendars } from '@/lib/passport/sync'

export async function requestPassportMagicLink (emailInput: string): Promise<{ ok: true; message: string }> {
  const email = normalizeEmail(emailInput)
  if (!email || !email.includes('@')) {
    return { ok: true, message: GENERIC_MAGIC_LINK_MESSAGE }
  }

  try {
    await syncAllowlistedCalendars()
  } catch (error) {
    console.error('passport sync before magic link failed', error)
  }

  const token = generateOpaqueToken()
  await db.insert(passportMagicLinks).values({
    id: nanoid(),
    email,
    tokenHash: hashOpaqueToken(token),
    expiresAt: magicLinkExpiry(),
  })

  const [registered] = await db
    .select({ id: lumaGuests.id })
    .from(lumaGuests)
    .where(eq(lumaGuests.email, email))
    .limit(1)

  if (registered) {
    const url = `${getAppUrl()}/passport/verify?token=${token}`
    await sendEmail({
      to: email,
      subject: 'Your Cursor × Grok Bot event passport link',
      text: `Sign in to your event passport:\n${url}\n\nThis link expires in 30 minutes. If you did not request it, you can ignore this email.`,
      html: `<p>Sign in to your event passport:</p><p><a href="${url}">${url}</a></p><p>This link expires in 30 minutes. If you did not request it, you can ignore this email.</p>`,
    })
  }

  return { ok: true, message: GENERIC_MAGIC_LINK_MESSAGE }
}

export async function setPassportPublic (isPublic: boolean): Promise<{ ok: boolean; message?: string }> {
  const profile = await getPassportProfile()
  if (!profile) return { ok: false, message: 'Sign in to update your passport.' }
  await db.update(passportProfiles).set({ isPublic, updatedAt: new Date() }).where(eq(passportProfiles.id, profile.id))
  revalidatePath('/passport')
  revalidatePath(`/passport/@${profile.handle}`)
  return { ok: true }
}

export async function setPassportHandle (rawHandle: string): Promise<{ ok: boolean; message?: string; handle?: string }> {
  const profile = await getPassportProfile()
  if (!profile) return { ok: false, message: 'Sign in to update your passport.' }
  if (profile.isPublic) return { ok: false, message: 'Turn off the public view before changing your handle.' }
  const handle = normalizeHandle(rawHandle)
  if (!isValidHandle(handle)) {
    return { ok: false, message: 'Handles use 3–30 lowercase letters, numbers, or underscores.' }
  }
  const [taken] = await db
    .select({ id: passportProfiles.id })
    .from(passportProfiles)
    .where(and(eq(passportProfiles.handle, handle)))
    .limit(1)
  if (taken && taken.id !== profile.id) return { ok: false, message: 'That handle is already taken.' }
  await db.update(passportProfiles).set({ handle, updatedAt: new Date() }).where(eq(passportProfiles.id, profile.id))
  revalidatePath('/passport')
  return { ok: true, handle }
}

export async function signOutPassport (): Promise<void> {
  const profile = await getPassportProfile()
  await clearPassportSession()
  revalidatePath('/passport')
  if (profile) revalidatePath(`/passport/@${profile.handle}`)
}
