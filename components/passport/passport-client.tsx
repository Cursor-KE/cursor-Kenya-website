'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { Download } from 'lucide-react'
import {
  PASSPORT_CAPACITY,
  PASSPORT_REWARD,
  SHARE_CARD_SIZES,
  type ShareCardSize,
} from '@/lib/passport/config'
import { formatStampDate, rewardProgress, stampsToNextReward } from '@/lib/passport/eligibility'
import { setPassportHandle, setPassportPublic, signOutPassport } from '@/lib/passport/actions'
import { PassportBrandLine, PassportFooterNote } from '@/components/passport/passport-brand'
import { FadeIn } from '@/components/motion-fade'
import { StampMark, stampColor } from '@/components/passport/stamp-mark'

export type ClientStamp = {
  eventId: string
  title: string
  startAt: string
  city: string | null
  track: string
}

export function PassportPrivateView ({
  handle,
  displayName,
  maskedEmail,
  isPublic,
  stamps,
}: {
  handle: string
  displayName: string | null
  maskedEmail: string
  isPublic: boolean
  stamps: ClientStamp[]
}) {
  const [pending, startTransition] = useTransition()
  const [publicOn, setPublicOn] = useState(isPublic)
  const [currentHandle, setCurrentHandle] = useState(handle)
  const [handleDraft, setHandleDraft] = useState(handle)
  const [message, setMessage] = useState<string | null>(null)
  const [shareEventId, setShareEventId] = useState(stamps[0]?.eventId ?? '')
  const [shareOpen, setShareOpen] = useState(false)

  const count = stamps.length
  const required = PASSPORT_REWARD.stampsRequired
  const remaining = stampsToNextReward(count, required)
  const progress = rewardProgress(count, required)
  const initial = (displayName ?? currentHandle).slice(0, 1).toUpperCase()
  const selectedStamp = stamps.find((stamp) => stamp.eventId === shareEventId) ?? stamps[0]
  const selectedIndex = selectedStamp ? stamps.findIndex((stamp) => stamp.eventId === selectedStamp.eventId) + 1 : 0

  const shareLinks = useMemo(() => {
    if (!selectedStamp) return []
    return (Object.keys(SHARE_CARD_SIZES) as ShareCardSize[]).map((size) => {
      const params = new URLSearchParams({
        handle: currentHandle,
        eventId: selectedStamp.eventId,
      })
      return {
        size,
        label: SHARE_CARD_SIZES[size].label,
        href: `/api/passport/card/${size}?${params.toString()}`,
      }
    })
  }, [currentHandle, selectedStamp])

  function togglePublic (next: boolean) {
    setPublicOn(next)
    startTransition(async () => {
      const result = await setPassportPublic(next)
      if (!result.ok) {
        setPublicOn(!next)
        setMessage(result.message ?? 'Could not update the public setting.')
      } else {
        setMessage(null)
      }
    })
  }

  function saveHandle (event: React.FormEvent) {
    event.preventDefault()
    startTransition(async () => {
      const result = await setPassportHandle(handleDraft)
      if (!result.ok) {
        setMessage(result.message ?? 'Could not update your handle.')
        return
      }
      if (result.handle) setCurrentHandle(result.handle)
      setMessage(null)
    })
  }

  const emptySlots = Math.max(0, Math.min(PASSPORT_CAPACITY, PASSPORT_CAPACITY - count))

  return (
    <div className="px-4 py-16 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <FadeIn>
          <PassportBrandLine />
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Your passport</h1>
        </FadeIn>

        <section className="rounded-2xl border border-border/90 bg-card/50 shadow-[0_0_0_1px_rgb(255_255_255/0.04)] backdrop-blur-md p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-primary text-[26px] font-bold text-primary-foreground">
                {initial}
              </div>
              <div>
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  {displayName ?? `@${currentHandle}`}
                </h2>
                <div className="mt-1 font-mono text-primary">@{currentHandle}</div>
              </div>
            </div>
            <span className="w-fit rounded-full border border-border bg-secondary px-3 py-1 font-mono text-xs text-muted-foreground">
              Luma · {maskedEmail}
            </span>
          </div>
        </section>

        <section className="rounded-2xl border border-border/90 bg-card/50 shadow-[0_0_0_1px_rgb(255_255_255/0.04)] backdrop-blur-md p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">Next reward</div>
              <div className="mt-2 text-3xl font-bold sm:text-4xl">
                {PASSPORT_REWARD.label}{' '}
                <span className="text-lg font-medium text-muted-foreground">· at {required} stamps</span>
              </div>
            </div>
            <div className="text-4xl font-bold tracking-tight sm:text-5xl">
              {count}<span className="text-muted-foreground/60">/{required}</span>
              <span className="ml-2 text-lg font-medium text-muted-foreground">stamps</span>
            </div>
          </div>
          <div className="relative mt-6 h-5 overflow-hidden rounded-full bg-secondary">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-primary to-primary-end"
              style={{ width: `${Math.max(progress * 100, count > 0 ? 8 : 0)}%` }}
            />
          </div>
          <div className="mt-3 flex justify-between font-mono text-xs text-muted-foreground">
            <span>0</span>
            <span>{remaining === 0 ? 'Reward threshold reached' : `${remaining} more to go`}</span>
            <span>{required}</span>
          </div>
        </section>

        <section>
          <div className="mb-5 flex items-end justify-between">
            <h2 className="text-2xl font-bold">My stamps</h2>
            <div className="font-mono text-sm text-muted-foreground">{count} of {PASSPORT_CAPACITY}</div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stamps.map((stamp, index) => {
              const color = stampColor(index + 1)
              const active = selectedStamp?.eventId === stamp.eventId
              return (
                <button
                  key={stamp.eventId}
                  type="button"
                  onClick={() => setShareEventId(stamp.eventId)}
                  className={`rounded-2xl border bg-card/50 shadow-[0_0_0_1px_rgb(255_255_255/0.04)] backdrop-blur-md transition-all px-5 py-6 text-center transition ${active ? 'border-primary/60' : 'border-border/90 hover:border-primary/40'}`}
                >
                  <StampMark index={index + 1} city={stamp.city} track={stamp.track} color={color} />
                  <div className="mt-3 text-lg font-bold leading-snug">{stamp.title}</div>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <Chip>{formatStampDate(stamp.startAt)}</Chip>
                    {stamp.city ? <Chip>{stamp.city}</Chip> : null}
                    <Chip color={color}>{stamp.track}</Chip>
                  </div>
                </button>
              )
            })}
            {count < PASSPORT_CAPACITY && (
              <div className="rounded-2xl border border-dashed border-border px-5 py-6 text-center">
                <div className="mx-auto flex h-[150px] w-[150px] items-center justify-center rounded-full border-2 border-dashed border-border text-3xl font-bold text-muted-foreground/60">
                  {String(count + 1).padStart(2, '0')}
                </div>
                <div className="mt-3 text-lg font-semibold text-muted-foreground">Next check-in</div>
                <div className="mt-3"><Chip muted>Scan at the door</Chip></div>
              </div>
            )}
            <div className="rounded-2xl border border-primary/40 px-5 py-6 text-center">
              <div className="mx-auto flex h-[150px] w-[150px] items-center justify-center rounded-full border-2 border-primary/50 text-primary">
                <svg width="54" height="54" viewBox="0 0 54 54" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="22" width="36" height="22" rx="2" />
                  <rect x="6" y="15" width="42" height="8" rx="2" />
                  <path d="M27 15v29M27 15c-6-9-14-6-10 0M27 15c6-9 14-6 10 0" />
                </svg>
              </div>
              <div className="mt-3 text-lg font-semibold text-primary">{PASSPORT_REWARD.label}</div>
              <div className="mt-3"><Chip color="var(--primary)">Unlocks at {required} stamps</Chip></div>
            </div>
            {emptySlots > 3 && (
              <div className="rounded-2xl border border-dashed border-border px-5 py-6 text-center">
                <div className="mx-auto flex h-[150px] w-[150px] items-center justify-center rounded-full border-2 border-dashed border-border text-3xl font-bold text-muted-foreground/60">+{emptySlots - 2}</div>
                <div className="mt-3 text-lg font-semibold text-muted-foreground">More slots</div>
                <div className="mt-3"><Chip muted>{PASSPORT_CAPACITY}-stamp passport</Chip></div>
              </div>
            )}
          </div>
          <p className="mt-5 text-sm text-muted-foreground">
            Stamps come from Luma check-ins at in-person events. Check in at the door and your stamp appears here.
          </p>
        </section>

        <section className="flex flex-col gap-5 rounded-2xl border border-border/90 bg-card/50 shadow-[0_0_0_1px_rgb(255_255_255/0.04)] backdrop-blur-md p-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 gap-4">
            <button
              type="button"
              role="switch"
              aria-checked={publicOn}
              disabled={pending}
              onClick={() => togglePublic(!publicOn)}
              className={`relative mt-1 h-[30px] w-[52px] flex-none rounded-full border transition ${publicOn ? 'border-primary bg-primary' : 'border-border bg-input'}`}
            >
              <span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full transition ${publicOn ? 'right-[3px] bg-primary-foreground' : 'left-[3px] bg-muted-foreground'}`} />
            </button>
            <div>
              <div className="text-2xl font-bold">
                Make my passport public{' '}
                <span className="align-middle font-mono text-xs text-muted-foreground rounded border border-border px-1.5 py-0.5">{publicOn ? 'ON' : 'OFF'}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Opt-in. When on, @{currentHandle} and your stamps are visible at cursorkenya.com/passport/@{currentHandle}. Your name and email always stay private.
              </p>
              {!publicOn && (
                <form onSubmit={saveHandle} className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="font-mono text-xs text-muted-foreground" htmlFor="passport-handle">Handle</label>
                  <input
                    id="passport-handle"
                    value={handleDraft}
                    onChange={(event) => setHandleDraft(event.target.value)}
                    className="h-9 rounded-lg border border-input bg-transparent px-3 font-mono text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                  />
                  <button type="submit" disabled={pending} className="h-9 rounded-lg border border-border bg-background px-3 text-sm transition hover:bg-muted">Save</button>
                </form>
              )}
            </div>
          </div>
          <div className="relative">
            <button
              type="button"
              disabled={!selectedStamp}
              onClick={() => setShareOpen((open) => !open)}
              className="inline-flex items-center justify-center gap-2 h-11 gap-2 rounded-lg bg-primary px-5 text-base font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
            >
              <Download className="size-5" />
              Share stamp
            </button>
            {shareOpen && shareLinks.length > 0 && (
              <div className="absolute right-0 z-10 mt-2 min-w-[220px] rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl">
                <p className="px-2 pb-2 font-mono text-[11px] text-muted-foreground">
                  {selectedStamp ? `Stamp ${selectedIndex}/${PASSPORT_CAPACITY}` : 'Pick a stamp'}
                </p>
                {shareLinks.map((link) => (
                  <a
                    key={link.size}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                  >
                    {link.label} · {SHARE_CARD_SIZES[link.size].width}×{SHARE_CARD_SIZES[link.size].height}
                  </a>
                ))}
              </div>
            )}
          </div>
        </section>

        {message ? <p className="text-sm text-destructive">{message}</p> : null}

        <div className="flex items-center justify-between">
          <PassportFooterNote url="cursorkenya.com/passport" />
          <button
            type="button"
            className="font-mono text-xs text-muted-foreground underline-offset-2 hover:underline"
            onClick={() => startTransition(() => signOutPassport())}
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  )
}

export function PassportPublicView ({
  handle,
  stamps,
}: {
  handle: string
  stamps: ClientStamp[]
}) {
  return (
    <div className="px-4 py-16 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <FadeIn>
          <PassportBrandLine />
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">@{handle}</h1>
          <p className="mt-3 text-lg text-muted-foreground">
            Event passport · <span className="text-foreground">{stamps.length} stamps</span> collected
          </p>
        </FadeIn>
        <section>
          <h2 className="mb-5 text-2xl font-bold">Stamps</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stamps.map((stamp, index) => {
              const color = stampColor(index + 1)
              return (
                <div key={stamp.eventId} className="rounded-2xl border border-border/90 bg-card/50 shadow-[0_0_0_1px_rgb(255_255_255/0.04)] backdrop-blur-md px-5 py-6 text-center">
                  <StampMark index={index + 1} city={stamp.city} track={stamp.track} color={color} />
                  <div className="mt-3 text-lg font-bold leading-snug">{stamp.title}</div>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <Chip>{formatStampDate(stamp.startAt)}</Chip>
                    {stamp.city ? <Chip>{stamp.city}</Chip> : null}
                    <Chip color={color}>{stamp.track}</Chip>
                  </div>
                </div>
              )
            })}
          </div>
          <p className="mt-5 text-sm text-muted-foreground">Stamps come from Luma check-ins.</p>
        </section>
        <section className="rounded-2xl border border-border/90 bg-card/50 shadow-[0_0_0_1px_rgb(255_255_255/0.04)] backdrop-blur-md p-6">
          <div className="text-xl font-bold">Collect your own stamps</div>
          <p className="mt-2 text-sm text-muted-foreground">Check in at a Cursor × Grok Bot meetup to start your passport.</p>
          <Link href="/passport" className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-5 font-semibold text-primary-foreground transition hover:bg-primary/90">
            Start your passport
          </Link>
        </section>
        <PassportFooterNote url={`cursorkenya.com/passport/@${handle}`} />
      </div>
    </div>
  )
}

export function PassportSignInForm ({ message }: { message?: string }) {
  const [pending, startTransition] = useTransition()
  const [sent, setSent] = useState(message ?? '')

  return (
    <div className="px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-6xl">
      <div className="max-w-xl">
        <PassportBrandLine className="mb-3" />
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Your passport</h1>
        <p className="mt-3 text-muted-foreground">
          Enter the email you used on Luma. If it has a registration, we&apos;ll send a sign-in link. Stamps come from in-person check-ins only.
        </p>
        <form
          className="mt-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const email = String(form.get('email') ?? '')
            startTransition(async () => {
              const { requestPassportMagicLink } = await import('@/lib/passport/actions')
              const result = await requestPassportMagicLink(email)
              setSent(result.message)
            })
          }}
        >
          <label className="block font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase" htmlFor="passport-email">Luma email</label>
          <input
            id="passport-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className="w-full h-11 rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
          />
          <button
            type="submit"
            disabled={pending}
            className="inline-flex w-full items-center justify-center h-11 rounded-lg bg-primary px-6 text-base font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
          >
            {pending ? 'Sending…' : 'Email me a sign-in link'}
          </button>
        </form>
        {sent ? <p className="mt-4 text-sm text-foreground">{sent}</p> : null}
        <div className="mt-10"><PassportFooterNote url="cursorkenya.com/passport" /></div>
      </div>
      </div>
    </div>
  )
}

function Chip ({ children, color, muted }: { children: React.ReactNode; color?: string; muted?: boolean }) {
  return (
    <span
      className={`rounded-full border px-2.5 py-1 font-mono text-xs ${
        muted
          ? 'border-dashed border-border text-muted-foreground'
          : color
            ? 'bg-secondary/60'
            : 'border-border bg-secondary text-secondary-foreground'
      }`}
      style={color && !muted ? { color, borderColor: `color-mix(in srgb, ${color} 40%, transparent)` } : undefined}
    >
      {children}
    </span>
  )
}
