import { PASSPORT_BRAND_LINE, PASSPORT_FOOTER_LINE } from '@/lib/passport/config'

/** The approved passport brand line, shown as a small eyebrow above the page title. */
export function PassportBrandLine ({ className = '' }: { className?: string }) {
  return (
    <p className={`inline-flex items-center gap-2 text-sm font-medium text-primary ${className}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
      {PASSPORT_BRAND_LINE}
    </p>
  )
}

export function PassportFooterNote ({ url }: { url?: string }) {
  return (
    <div className="flex flex-col items-start justify-between gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center">
      {url ? <span>{url}</span> : <span />}
      <span>{PASSPORT_FOOTER_LINE}</span>
    </div>
  )
}
