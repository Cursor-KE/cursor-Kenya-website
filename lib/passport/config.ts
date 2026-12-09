/**
 * Passport product config.
 *
 * Stamps come only from in-person check-ins on Felix's SpaceXSI Community
 * Luma calendar. An empty allowlist would mean no stamps.
 */
export const PASSPORT_BRAND_LINE = 'Cursor × Grok Bot · SpaceXSI Community Kenya'
export const PASSPORT_WORDMARK = 'Cursor × Grok Bot'
export const PASSPORT_COMMUNITY_PILL = 'SpaceXSI Community Kenya'
export const PASSPORT_FOOTER_LINE = 'Community-run · SpaceXSI Community Kenya'

/** Placeholder reward kept here so it can be changed without a schema change. */
export const PASSPORT_REWARD = {
  label: 'Reward TBD',
  stampsRequired: 5,
} as const

/** Visual capacity of the stamp grid (matches the mockup's 10-stamp passport). */
export const PASSPORT_CAPACITY = 10

/**
 * Luma calendar IDs that may award stamps (they usually start with `cal-`).
 *
 * Felix said only his SpaceXSI Community events count. The connected Luma
 * account has exactly one matching calendar: "SpaceXSI for Nairobi, Kenya,
 * Africa" (slug spacexaikenya, luma.com/spacexaikenya). The other calendars
 * in the account (blackie labs, Personal) are not included.
 *
 * An empty list means no event earns a stamp.
 */
export const LUMA_CALENDAR_ALLOWLIST: readonly string[] = [
  'cal-pUsbylvDdkG2Bhk',
]

export const MAGIC_LINK_TTL_MS = 30 * 60 * 1000
export const PASSPORT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
export const PASSPORT_SESSION_COOKIE = 'passport_session'
export const HANDLE_PATTERN = /^[a-z0-9_]{3,30}$/

export const SHARE_CARD_SIZES = {
  x: { width: 1600, height: 900, label: 'X' },
  linkedin: { width: 1200, height: 627, label: 'LinkedIn' },
  'ig-story': { width: 1080, height: 1920, label: 'IG story' },
} as const

export type ShareCardSize = keyof typeof SHARE_CARD_SIZES

export const GENERIC_MAGIC_LINK_MESSAGE = 'If that email has a Luma registration, a sign-in link is on its way.'
