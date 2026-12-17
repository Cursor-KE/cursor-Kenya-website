import { ImageResponse } from 'next/og'
import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { passportProfiles } from '@/db/schema'
import {
  PASSPORT_CAPACITY,
  PASSPORT_COMMUNITY_PILL,
  PASSPORT_FOOTER_LINE,
  PASSPORT_WORDMARK,
  SHARE_CARD_SIZES,
  type ShareCardSize,
} from '@/lib/passport/config'
import { formatStampDate, normalizeHandle } from '@/lib/passport/eligibility'
import { getPassportProfile } from '@/lib/passport/session'
import { getStampsForEmail } from '@/lib/passport/stamps'
import { stampColor } from '@/components/passport/stamp-mark'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isShareCardSize (value: string): value is ShareCardSize {
  return value in SHARE_CARD_SIZES
}

export async function GET (
  request: Request,
  context: { params: Promise<{ size: string }> },
) {
  const { size } = await context.params
  if (!isShareCardSize(size)) {
    return NextResponse.json({ error: 'Unknown share card size' }, { status: 404 })
  }

  const url = new URL(request.url)
  const handle = normalizeHandle(url.searchParams.get('handle') ?? '')
  const eventId = url.searchParams.get('eventId') ?? ''
  if (!handle || !eventId) {
    return NextResponse.json({ error: 'Missing handle or event' }, { status: 400 })
  }

  const [profile] = await db.select().from(passportProfiles).where(eq(passportProfiles.handle, handle)).limit(1)
  if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (!profile.isPublic) {
    const session = await getPassportProfile()
    if (!session || session.id !== profile.id) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
  }

  const stamps = await getStampsForEmail(profile.email)
  const index = stamps.findIndex((stamp) => stamp.eventId === eventId)
  const stamp = index >= 0 ? stamps[index] : null
  if (!stamp) return NextResponse.json({ error: 'Stamp not found' }, { status: 404 })

  const { width, height } = SHARE_CARD_SIZES[size]
  const color = stampColor(index + 1)
  const isStory = size === 'ig-story'
  const pad = isStory ? 80 : 56
  const titleSize = isStory ? 84 : size === 'x' ? 72 : 56
  const number = String(index + 1).padStart(2, '0')
  const date = formatStampDate(stamp.startAt)
  const city = stamp.city ?? ''
  const headline = stamp.title
  const subtitle = [date, stamp.track ? `${stamp.track} track` : null].filter(Boolean).join(' · ')

  return new ImageResponse(
    (
      <div
        style={{
          width,
          height,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#0f0e0a',
          color: '#edecec',
          padding: pad,
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', justifyContent: isStory ? 'center' : 'space-between', alignItems: 'center', flexDirection: isStory ? 'column' : 'row', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 18, height: 18, borderRadius: 999, background: '#f54e00' }} />
            <div style={{ fontSize: isStory ? 44 : 32, fontWeight: 700 }}>{PASSPORT_WORDMARK}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px solid #2a2722', borderRadius: 999, padding: '8px 18px', color: '#e8e6e3', background: '#26241e', fontSize: isStory ? 24 : 18 }}>
            <div style={{ width: 8, height: 8, borderRadius: 999, background: '#f54e00' }} />
            <span>{PASSPORT_COMMUNITY_PILL}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: isStory ? 'center' : 'space-between', gap: 40, flexDirection: isStory ? 'column' : 'row' }}>
          <div
            style={{
              width: isStory ? 320 : 220,
              flexShrink: 0,
              height: isStory ? 320 : 220,
              borderRadius: 999,
              border: `3px solid ${color}`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color,
            }}
          >
            <div style={{ fontSize: 16, letterSpacing: 4 }}>STAMP</div>
            <div style={{ fontSize: isStory ? 96 : 72, fontWeight: 700, lineHeight: 1 }}>{number}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: isStory ? 'center' : 'flex-start', textAlign: isStory ? 'center' : 'left', width: isStory ? 800 : width - 2 * pad - 220 - 40 }}>
            <div style={{ color: '#a9a6a1', fontSize: isStory ? 28 : 22, marginBottom: 12 }}>Passport stamp</div>
            <div style={{ color, fontSize: isStory ? 36 : 28, marginBottom: 10 }}>{`Stamp ${index + 1}/${PASSPORT_CAPACITY}`}</div>
            <div style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1.05, letterSpacing: -1.5, wordBreak: 'break-word' }}>{headline}</div>
            {city ? <div style={{ color, fontSize: isStory ? 38 : 30, marginTop: 8 }}>{city}</div> : null}
            <div style={{ marginTop: 18, color: '#e8e6e3', fontSize: isStory ? 28 : 22 }}>{subtitle}</div>
            <div style={{ marginTop: 16, color: '#f54e00', fontSize: isStory ? 28 : 22 }}>{`@${profile.handle}`}</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: isStory ? 'center' : 'space-between', alignItems: 'center', color: '#a9a6a1', fontSize: isStory ? 26 : 20, flexDirection: isStory ? 'column' : 'row', gap: 10 }}>
          <div>cursorkenya.com/passport</div>
          <div>{PASSPORT_FOOTER_LINE}</div>
        </div>
      </div>
    ),
    { width, height },
  )
}
