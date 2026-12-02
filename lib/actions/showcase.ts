'use server'

import { desc, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { requireApprovedAdmin } from '@/lib/auth/session'
import { db } from '@/db'
import { communityShowcase } from '@/db/schema'

function revalidateShowcase () {
  revalidatePath('/admin/community-showcase')
}

export async function updateShowcaseStatus (
  id: string,
  status: 'pending' | 'approved' | 'rejected'
) {
  await requireApprovedAdmin()
  const patch =
    status === 'approved'
      ? { status }
      : { status, featured: false as const }
  await db.update(communityShowcase).set(patch).where(eq(communityShowcase.id, id))
  revalidateShowcase()
}

export async function toggleShowcaseFeatured (id: string) {
  await requireApprovedAdmin()
  const rows = await db.select().from(communityShowcase).where(eq(communityShowcase.id, id)).limit(1)
  const row = rows[0]
  if (!row || row.status !== 'approved') return
  await db
    .update(communityShowcase)
    .set({ featured: !row.featured })
    .where(eq(communityShowcase.id, id))
  revalidateShowcase()
}

export async function swapShowcaseOrder (id: string, direction: 'up' | 'down') {
  await requireApprovedAdmin()
  const all = await db.select().from(communityShowcase).orderBy(desc(communityShowcase.sortOrder))
  const idx = all.findIndex((r) => r.id === id)
  if (idx === -1) return
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1
  if (swapIdx < 0 || swapIdx >= all.length) return
  const a = all[idx]
  const b = all[swapIdx]
  const orderA = a.sortOrder
  const orderB = b.sortOrder
  await db.update(communityShowcase).set({ sortOrder: orderB }).where(eq(communityShowcase.id, a.id))
  await db.update(communityShowcase).set({ sortOrder: orderA }).where(eq(communityShowcase.id, b.id))
  revalidateShowcase()
}

export async function deleteShowcase (id: string) {
  await requireApprovedAdmin()
  await db.delete(communityShowcase).where(eq(communityShowcase.id, id))
  revalidateShowcase()
}
