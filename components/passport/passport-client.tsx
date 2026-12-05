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
import { PassportCommunityPill, PassportFooterNote, PassportWordmark } from '@/components/passport/passport-brand'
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
    <div className="bg-[#0a0a0c] px-4 py-10 text-[#f4f4f1] sm:px-6 sm:py-14">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <PassportWordmark />
            <p className="mt-2 font-[family-name:var(--font-passport-mono)] text-xs text-[#8d8d93]">cursorkenya.com/passport</p>
          </div>
          <PassportCommunityPill />
        </header>

        <section className="rounded-[22px] border border-[#2a2a30] bg-[#111114] p-6 sm:p-8">
          <div className="font-[family-name:var(--font-passport-mono)] text-xs tracking-[0.14em] text-[#8d8d93] uppercase">Your passport</div>
          <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#d9ff45] font-[family-name:var(--font-passport-display)] text-[26px] font-bold text-[#0a0a0c]">
                {initial}
              </div>
              <div>
                <h1 className="font-[family-name:var(--font-passport-display)] text-3xl font-bold tracking-tight sm:text-4xl">
                  {displayName ?? `@${currentHandle}`}
                </h1>
                <div className="mt-1 font-[family-name:var(--font-passport-mono)] text-[#d9ff45]">@{currentHandle}</div>
              </div>
            </div>
            <span className="w-fit rounded-lg border border-[#2a2a30] bg-[#17171b] px-2.5 py-1 font-[family-name:var(--font-passport-mono)] text-xs text-[#a4a4aa]">
              Luma · {maskedEmail}
            </span>
          </div>
        </section>

        <section className="rounded-[22px] border border-[#2a2a30] bg-[#111114] p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="font-[family-name:var(--font-passport-mono)] text-xs tracking-[0.14em] text-[#8d8d93] uppercase">Next reward</div>
              <div className="mt-2 font-[family-name:var(--font-passport-display)] text-3xl font-bold sm:text-4xl">
                {PASSPORT_REWARD.label}{' '}
                <span className="text-lg font-medium text-[#8d8d93]">· at {required} stamps</span>
              </div>
            </div>
            <div className="font-[family-name:var(--font-passport-display)] text-5xl font-bold tracking-tight sm:text-6xl">
              {count}<span className="text-[#6c6c73]">/{required}</span>
              <span className="ml-2 text-lg font-medium text-[#8d8d93]">stamps</span>
            </div>
          </div>
          <div className="relative mt-6 h-5 overflow-hidden rounded-full bg-[#1e1e23]">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#5eead4] via-[#ffc83d] to-[#ff7a59]"
              style={{ width: `${Math.max(progress * 100, count > 0 ? 8 : 0)}%` }}
            />
          </div>
          <div className="mt-3 flex justify-between font-[family-name:var(--font-passport-mono)] text-xs text-[#8d8d93]">
            <span>0</span>
            <span>{remaining === 0 ? 'Reward threshold reached' : `${remaining} more to go`}</span>
            <span>{required}</span>
          </div>
        </section>

        <section>
          <div className="mb-5 flex items-end justify-between">
            <h2 className="font-[family-name:var(--font-passport-display)] text-2xl font-bold">My stamps</h2>
            <div className="font-[family-name:var(--font-passport-mono)] text-sm text-[#8d8d93]">{count} of {PASSPORT_CAPACITY}</div>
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
                  className={`rounded-[22px] border bg-[#111114] px-5 py-6 text-center transition ${active ? 'border-[#d9ff45]/50' : 'border-[#2a2a30]'}`}
                >
                  <StampMark index={index + 1} city={stamp.city} track={stamp.track} color={color} />
                  <div className="mt-3 font-[family-name:var(--font-passport-display)] text-lg font-bold leading-snug">{stamp.title}</div>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <Chip>{formatStampDate(stamp.startAt)}</Chip>
                    {stamp.city ? <Chip>{stamp.city}</Chip> : null}
                    <Chip color={color}>{stamp.track}</Chip>
                  </div>
                </button>
              )
            })}
            {count < PASSPORT_CAPACITY && (
              <div className="rounded-[22px] border border-dashed border-[#3a3a42] px-5 py-6 text-center">
                <div className="mx-auto flex h-[150px] w-[150px] items-center justify-center rounded-full border-2 border-dashed border-[#3a3a42] font-[family-name:var(--font-passport-display)] text-3xl font-bold text-[#4a4a52]">
                  {String(count + 1).padStart(2, '0')}
                </div>
                <div className="mt-3 font-[family-name:var(--font-passport-display)] text-lg font-bold text-[#b9b9b4]">Next check-in</div>
                <div className="mt-3"><Chip muted>Scan at the door</Chip></div>
              </div>
            )}
            <div className="rounded-[22px] border border-[#d9ff4577] px-5 py-6 text-center">
              <div className="mx-auto flex h-[150px] w-[150px] items-center justify-center rounded-full border-2 border-[#d9ff4588] text-[#d9ff45]">
                <svg width="54" height="54" viewBox="0 0 54 54" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="22" width="36" height="22" rx="2" />
                  <rect x="6" y="15" width="42" height="8" rx="2" />
                  <path d="M27 15v29M27 15c-6-9-14-6-10 0M27 15c6-9 14-6 10 0" />
                </svg>
              </div>
              <div className="mt-3 font-[family-name:var(--font-passport-display)] text-lg font-bold text-[#d9ff45]">{PASSPORT_REWARD.label}</div>
              <div className="mt-3"><Chip color="#d9ff45">Unlocks at {required} stamps</Chip></div>
            </div>
            {emptySlots > 3 && (
              <div className="rounded-[22px] border border-dashed border-[#3a3a42] px-5 py-6 text-center">
                <div className="mx-auto flex h-[150px] w-[150px] items-center justify-center rounded-full border-2 border-dashed border-[#3a3a42] font-[family-name:var(--font-passport-display)] text-3xl font-bold text-[#4a4a52]">+{emptySlots - 2}</div>
                <div className="mt-3 font-[family-name:var(--font-passport-display)] text-lg font-bold text-[#b9b9b4]">More slots</div>
                <div className="mt-3"><Chip muted>{PASSPORT_CAPACITY}-stamp passport</Chip></div>
              </div>
            )}
          </div>
          <p className="mt-5 text-sm text-[#8d8d93]">
            Stamps come from Luma check-ins at in-person events. Check in at the door and your stamp appears here.
          </p>
        </section>

        <section className="flex flex-col gap-5 rounded-[22px] border border-[#2a2a30] bg-[#111114] p-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 gap-4">
            <button
              type="button"
              role="switch"
              aria-checked={publicOn}
              disabled={pending}
              onClick={() => togglePublic(!publicOn)}
              className={`relative mt-1 h-[30px] w-[52px] flex-none rounded-full border transition ${publicOn ? 'border-[#d9ff45]/50 bg-[#d9ff45]' : 'border-[#3a3a42] bg-[#26262c]'}`}
            >
              <span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full transition ${publicOn ? 'right-[3px] bg-[#0a0a0c]' : 'left-[3px] bg-[#8d8d93]'}`} />
            </button>
            <div>
              <div className="font-[family-name:var(--font-passport-display)] text-2xl font-bold">
                Make my passport public{' '}
                <span className="align-middle font-[family-name:var(--font-passport-mono)] text-xs text-[#a4a4aa] border border-[#34343a] rounded px-1.5 py-0.5">{publicOn ? 'ON' : 'OFF'}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#a4a4aa]">
                Opt-in. When on, @{currentHandle} and your stamps are visible at cursorkenya.com/passport/@{currentHandle}. Your name and email always stay private.
              </p>
              {!publicOn && (
                <form onSubmit={saveHandle} className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="font-[family-name:var(--font-passport-mono)] text-xs text-[#8d8d93]" htmlFor="passport-handle">Handle</label>
                  <input
                    id="passport-handle"
                    value={handleDraft}
                    onChange={(event) => setHandleDraft(event.target.value)}
                    className="rounded-lg border border-[#34343a] bg-[#17171b] px-3 py-1.5 font-[family-name:var(--font-passport-mono)] text-sm text-[#f4f4f1] outline-none focus:border-[#d9ff45]/50"
                  />
                  <button type="submit" disabled={pending} className="rounded-lg border border-[#34343a] px-3 py-1.5 text-sm">Save</button>
                </form>
              )}
            </div>
          </div>
          <div className="relative">
            <button
              type="button"
              disabled={!selectedStamp}
              onClick={() => setShareOpen((open) => !open)}
              className="inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#d9ff45] px-6 py-3.5 font-[family-name:var(--font-passport-display)] text-[17px] font-bold text-[#0a0a0c] disabled:opacity-50"
            >
              <Download className="size-5" />
              Share stamp
            </button>
            {shareOpen && shareLinks.length > 0 && (
              <div className="absolute right-0 z-10 mt-2 min-w-[220px] rounded-xl border border-[#2a2a30] bg-[#111114] p-2 shadow-xl">
                <p className="px-2 pb-2 font-[family-name:var(--font-passport-mono)] text-[11px] text-[#8d8d93]">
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

        {message ? <p className="text-sm text-[#ff7a59]">{message}</p> : null}

        <div className="flex items-center justify-between">
          <PassportFooterNote url="cursorkenya.com/passport" />
          <button
            type="button"
            className="font-[family-name:var(--font-passport-mono)] text-xs text-[#8d8d93] underline-offset-2 hover:underline"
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
    <div className="bg-[#0a0a0c] px-4 py-10 text-[#f4f4f1] sm:px-6 sm:py-14">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <PassportWordmark />
          <PassportCommunityPill />
        </header>
        <section>
          <h1 className="font-[family-name:var(--font-passport-display)] text-5xl font-bold tracking-tight sm:text-7xl">@{handle}</h1>
          <p className="mt-3 text-lg text-[#a4a4aa]">
            Event passport · <span className="text-[#f4f4f1]">{stamps.length} stamps</span> collected
          </p>
        </section>
        <section>
          <h2 className="mb-5 font-[family-name:var(--font-passport-display)] text-2xl font-bold">Stamps</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stamps.map((stamp, index) => {
              const color = stampColor(index + 1)
              return (
                <div key={stamp.eventId} className="rounded-[22px] border border-[#2a2a30] bg-[#111114] px-5 py-6 text-center">
                  <StampMark index={index + 1} city={stamp.city} track={stamp.track} color={color} />
                  <div className="mt-3 font-[family-name:var(--font-passport-display)] text-lg font-bold leading-snug">{stamp.title}</div>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <Chip>{formatStampDate(stamp.startAt)}</Chip>
                    {stamp.city ? <Chip>{stamp.city}</Chip> : null}
                    <Chip color={color}>{stamp.track}</Chip>
                  </div>
                </div>
              )
            })}
          </div>
          <p className="mt-5 text-sm text-[#8d8d93]">Stamps come from Luma check-ins.</p>
        </section>
        <section className="rounded-[22px] border border-[#2a2a30] bg-[#111114] p-6">
          <div className="font-[family-name:var(--font-passport-display)] text-xl font-bold">Collect your own stamps</div>
          <p className="mt-2 text-sm text-[#a4a4aa]">Check in at a Cursor × Grok Bot meetup to start your passport.</p>
          <Link href="/passport" className="mt-4 inline-flex rounded-[14px] bg-[#d9ff45] px-5 py-3 font-[family-name:var(--font-passport-display)] font-bold text-[#0a0a0c]">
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
    <div className="bg-[#0a0a0c] px-4 py-16 text-[#f4f4f1] sm:px-6">
      <div className="mx-auto max-w-lg">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <PassportWordmark />
          <PassportCommunityPill />
        </header>
        <h1 className="font-[family-name:var(--font-passport-display)] text-4xl font-bold tracking-tight sm:text-5xl">Your passport</h1>
        <p className="mt-3 text-[#a4a4aa]">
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
          <label className="block font-[family-name:var(--font-passport-mono)] text-xs tracking-[0.14em] text-[#8d8d93] uppercase" htmlFor="passport-email">Luma email</label>
          <input
            id="passport-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className="w-full rounded-xl border border-[#2a2a30] bg-[#111114] px-4 py-3 outline-none focus:border-[#d9ff45]/50"
          />
          <button
            type="submit"
            disabled={pending}
            className="inline-flex w-full items-center justify-center rounded-[14px] bg-[#d9ff45] px-6 py-3.5 font-[family-name:var(--font-passport-display)] text-[17px] font-bold text-[#0a0a0c] disabled:opacity-60"
          >
            {pending ? 'Sending…' : 'Email me a sign-in link'}
          </button>
        </form>
        {sent ? <p className="mt-4 text-sm text-[#c9c9c4]">{sent}</p> : null}
        <div className="mt-10"><PassportFooterNote url="cursorkenya.com/passport" /></div>
      </div>
    </div>
  )
}

function Chip ({ children, color, muted }: { children: React.ReactNode; color?: string; muted?: boolean }) {
  return (
    <span
      className="rounded-full border px-2.5 py-1 font-[family-name:var(--font-passport-mono)] text-[12.5px]"
      style={{
        color: muted ? '#8d8d93' : color ?? '#d6d6d0',
        borderColor: muted ? '#34343a' : color ? `${color}66` : '#34343a',
        background: muted ? 'transparent' : '#17171b',
      }}
    >
      {children}
    </span>
  )
}
