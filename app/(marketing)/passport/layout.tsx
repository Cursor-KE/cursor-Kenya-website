import { IBM_Plex_Mono, Space_Grotesk } from 'next/font/google'
import type { Metadata } from 'next'
import { PASSPORT_BRAND_LINE } from '@/lib/passport/config'

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-passport-display',
  weight: ['500', '700'],
})

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-passport-mono',
  weight: ['500', '600'],
})

export const metadata: Metadata = {
  title: 'Event passport',
  description: `${PASSPORT_BRAND_LINE} event passport — stamps from Luma check-ins.`,
}

export default function PassportLayout ({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${spaceGrotesk.variable} ${ibmPlexMono.variable}`}>
      {children}
    </div>
  )
}
