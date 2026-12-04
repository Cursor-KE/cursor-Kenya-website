import 'server-only'

import { and, eq, gt } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { nanoid } from 'nanoid'
import { db } from '@/db'
import { passportProfiles, passportSessions } from '@/db/schema'
import {
  PASSPORT_SESSION_COOKIE,
  PASSPORT_SESSION_TTL_MS,
} from '@/lib/passport/config'
import { generateOpaqueToken, hashOpaqueToken } from '@/lib/passport/tokens'

export type PassportSessionProfile = {
  id: string
  email: string
  handle: string
  displayName: string | null
  isPublic: boolean
}

function cookieSecure (): boolean {
  return process.env.NODE_ENV === 'production'
}

export async function createPassportSession (profileId: string): Promise<string> {
  const token = generateOpaqueToken()
  const now = new Date()
  await db.insert(passportSessions).values({
    id: nanoid(),
    profileId,
    tokenHash: hashOpaqueToken(token),
    expiresAt: new Date(now.getTime() + PASSPORT_SESSION_TTL_MS),
  })
  const jar = await cookies()
  jar.set(PASSPORT_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSecure(),
    path: '/',
    maxAge: Math.floor(PASSPORT_SESSION_TTL_MS / 1000),
  })
  return token
}

export async function clearPassportSession (): Promise<void> {
  const jar = await cookies()
  const token = jar.get(PASSPORT_SESSION_COOKIE)?.value
  if (token) {
    await db.delete(passportSessions).where(eq(passportSessions.tokenHash, hashOpaqueToken(token)))
  }
  jar.delete(PASSPORT_SESSION_COOKIE)
}

export async function getPassportProfile (): Promise<PassportSessionProfile | null> {
  const jar = await cookies()
  const token = jar.get(PASSPORT_SESSION_COOKIE)?.value
  if (!token) return null

  const tokenHash = hashOpaqueToken(token)
  const now = new Date()
  const [row] = await db
    .select({
      id: passportProfiles.id,
      email: passportProfiles.email,
      handle: passportProfiles.handle,
      displayName: passportProfiles.displayName,
      isPublic: passportProfiles.isPublic,
      expiresAt: passportSessions.expiresAt,
    })
    .from(passportSessions)
    .innerJoin(passportProfiles, eq(passportProfiles.id, passportSessions.profileId))
    .where(and(eq(passportSessions.tokenHash, tokenHash), gt(passportSessions.expiresAt, now)))
    .limit(1)

  if (!row) return null
  return {
    id: row.id,
    email: row.email,
    handle: row.handle,
    displayName: row.displayName,
    isPublic: row.isPublic,
  }
}
