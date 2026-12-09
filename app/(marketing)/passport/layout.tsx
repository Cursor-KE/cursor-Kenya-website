import type { Metadata } from 'next'
import { PASSPORT_BRAND_LINE } from '@/lib/passport/config'

export const metadata: Metadata = {
  title: 'Event passport',
  description: `${PASSPORT_BRAND_LINE} event passport — stamps from Luma check-ins.`,
}

export default function PassportLayout ({ children }: { children: React.ReactNode }) {
  return children
}
