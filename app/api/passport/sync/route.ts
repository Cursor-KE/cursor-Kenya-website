import { NextResponse } from 'next/server'
import { verifyLumaWebhookToken } from '@/lib/luma/webhook-auth'
import { syncAllowlistedCalendars } from '@/lib/passport/sync'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST (request: Request) {
  if (!process.env.LUMA_WEBHOOK_ROUTE_TOKEN || !verifyLumaWebhookToken(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await syncAllowlistedCalendars({ force: true })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    console.error('passport luma sync failed', error)
    return NextResponse.json({ error: 'Sync failed' }, { status: 500 })
  }
}
