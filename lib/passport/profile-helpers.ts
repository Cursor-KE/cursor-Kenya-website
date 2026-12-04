import 'server-only'

import { desc, eq } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db } from '@/db'
import { lumaGuests, passportProfiles } from '@/db/schema'
import { maskDisplayName, normalizeEmail, suggestHandle } from '@/lib/passport/eligibility'

export async function latestLumaDisplayName (email: string): Promise<string | null> {
  const [row] = await db
    .select({ name: lumaGuests.name, firstName: lumaGuests.firstName, lastName: lumaGuests.lastName })
    .from(lumaGuests)
    .where(eq(lumaGuests.email, normalizeEmail(email)))
    .orderBy(desc(lumaGuests.registeredAt))
    .limit(1)
  if (!row) return null
  const combined = [row.firstName, row.lastName].filter(Boolean).join(' ').trim()
  return maskDisplayName(combined || row.name)
}

async function uniqueHandle (email: string): Promise<string> {
  const base = suggestHandle(email)
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const handle = attempt === 0 ? base : `${base.slice(0, 24)}_${attempt + 1}`.slice(0, 30)
    const [existing] = await db.select({ id: passportProfiles.id }).from(passportProfiles).where(eq(passportProfiles.handle, handle)).limit(1)
    if (!existing) return handle
  }
  return `${base.slice(0, 20)}_${nanoid(6).toLowerCase()}`.replace(/[^a-z0-9_]/g, '').slice(0, 30)
}

export async function ensurePassportProfile (email: string, displayName?: string | null) {
  const normalized = normalizeEmail(email)
  const [existing] = await db.select().from(passportProfiles).where(eq(passportProfiles.email, normalized)).limit(1)
  if (existing) {
    if (displayName && !existing.displayName) {
      const [updated] = await db
        .update(passportProfiles)
        .set({ displayName, updatedAt: new Date() })
        .where(eq(passportProfiles.id, existing.id))
        .returning()
      return updated ?? existing
    }
    return existing
  }
  const [created] = await db.insert(passportProfiles).values({
    id: nanoid(),
    email: normalized,
    handle: await uniqueHandle(normalized),
    displayName: displayName ?? null,
    isPublic: false,
  }).returning()
  if (!created) throw new Error('Could not create a passport profile')
  return created
}
