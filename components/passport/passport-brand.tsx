import {
  PASSPORT_COMMUNITY_PILL,
  PASSPORT_FOOTER_LINE,
  PASSPORT_WORDMARK,
} from '@/lib/passport/config'

export function PassportWordmark ({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#d9ff45]/40 text-[#d9ff45]" aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-[#d9ff45]" />
      </span>
      <span className="font-[family-name:var(--font-passport-display)] text-lg font-bold tracking-tight text-[#f4f4f1] sm:text-xl">
        {PASSPORT_WORDMARK}
      </span>
    </div>
  )
}

export function PassportCommunityPill () {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-[#34343a] bg-[#131316] px-3.5 py-1.5 font-[family-name:var(--font-passport-mono)] text-xs tracking-wide text-[#c9c9c4] sm:text-sm">
      <i className="block h-1.5 w-1.5 rounded-full bg-[#d9ff45]" aria-hidden="true" />
      {PASSPORT_COMMUNITY_PILL}
    </div>
  )
}

export function PassportFooterNote ({ url }: { url?: string }) {
  return (
    <div className="flex flex-col items-start justify-between gap-2 font-[family-name:var(--font-passport-mono)] text-xs tracking-wide text-[#77777e] sm:flex-row sm:items-center">
      {url ? <span>{url}</span> : <span />}
      <span>{PASSPORT_FOOTER_LINE}</span>
    </div>
  )
}
