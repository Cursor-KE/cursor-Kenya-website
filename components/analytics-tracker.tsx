'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

const ENDPOINT = '/api/analytics/collect'
const SESSION_KEY = 'ck_sid'

function tracking (): boolean {
  if (typeof navigator === 'undefined') return false
  if (navigator.doNotTrack === '1' || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl) {
    return false
  }
  if (navigator.webdriver) return false
  return true
}

let memorySid: string | null = null

/** Per-tab session id in sessionStorage (no cookie). Falls back to memory if storage is blocked. */
function sessionId (): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY)
    if (existing) return existing
    const sid = randomId()
    window.sessionStorage.setItem(SESSION_KEY, sid)
    return sid
  } catch {
    memorySid ??= randomId()
    return memorySid
  }
}

function randomId (): string {
  const bytes = new Uint8Array(12)
  window.crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function send (payload: Record<string, string | undefined>) {
  try {
    const body = JSON.stringify({ ...payload, sid: sessionId() })
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'application/json' }))) return
    void fetch(ENDPOINT, { method: 'POST', body, keepalive: true }).catch(() => {})
  } catch {
    // never break the page
  }
}

function clickLabel (el: Element): string {
  const explicit = el.closest('[data-track]')?.getAttribute('data-track')
  if (explicit) return explicit
  const aria = el.getAttribute('aria-label')
  if (aria) return aria
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (text) return text
  const href = el.getAttribute('href')
  return href ?? el.tagName.toLowerCase()
}

/**
 * Records a pageview per route change and clicks on links, buttons and
 * `data-track` elements. Cookieless; honours Do Not Track.
 */
export function AnalyticsTracker () {
  const pathname = usePathname()
  const first = useRef(true)

  useEffect(() => {
    if (!tracking()) return
    send({
      type: 'pageview',
      path: pathname,
      ref: first.current ? document.referrer || undefined : undefined,
    })
    first.current = false
  }, [pathname])

  useEffect(() => {
    if (!tracking()) return
    function onClick (event: MouseEvent) {
      try {
        const origin = event.target instanceof Element ? event.target : null
        const el = origin?.closest('a[href], button, [role="button"], [data-track]')
        if (!el) return
        const anchor = el instanceof HTMLAnchorElement ? el : el.closest('a')
        let href = anchor?.getAttribute('href') ?? undefined
        if (href?.startsWith('#') || href?.startsWith('javascript:')) href = undefined
        if (href) {
          try {
            const url = new URL(href, window.location.href)
            href = url.origin === window.location.origin ? url.pathname : url.href
          } catch {
            href = undefined
          }
        }
        const label = clickLabel(el)
        if (!label && !href) return
        send({
          type: 'click',
          path: window.location.pathname,
          label: label || href,
          target: href,
        })
      } catch {
        // never break the page
      }
    }
    document.addEventListener('click', onClick, { capture: true })
    return () => document.removeEventListener('click', onClick, { capture: true })
  }, [])

  return null
}
