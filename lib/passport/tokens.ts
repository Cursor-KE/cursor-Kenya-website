import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { MAGIC_LINK_TTL_MS } from '@/lib/passport/config'

export function generateOpaqueToken (): string {
  return randomBytes(32).toString('hex')
}

export function hashOpaqueToken (token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function tokensMatch (left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

export type MagicLinkRecord = {
  expiresAt: Date
  usedAt: Date | null
}

export function isMagicLinkValid (
  record: MagicLinkRecord | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!record) return false
  if (record.usedAt) return false
  if (record.expiresAt.getTime() <= now.getTime()) return false
  return true
}

export function magicLinkExpiry (now: Date = new Date(), ttlMs = MAGIC_LINK_TTL_MS): Date {
  return new Date(now.getTime() + ttlMs)
}
