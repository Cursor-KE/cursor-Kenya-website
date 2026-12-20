import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const source = readFileSync(new URL('../lib/luma/webhook.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText

function sha256 (value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function field (name: string) {
  return { name }
}

function loadWebhookModule (input: {
  deliveries: Map<string, Record<string, unknown>>
  guests?: Map<string, Record<string, unknown>>
}) {
  const lumaWebhookDeliveries = {
    id: field('id'),
    status: field('status'),
    eventType: field('eventType'),
    lumaObjectId: field('lumaObjectId'),
  }
  const lumaEvents = { id: field('eventId') }
  const lumaGuests = { id: field('guestId') }
  const lumaTickets = { id: field('ticketId') }

  const db = {
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown>) => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            if (table !== lumaWebhookDeliveries) throw new Error('unexpected insert')
            if (input.deliveries.has(String(values.id))) return []
            input.deliveries.set(String(values.id), { ...values })
            return [{ id: values.id }]
          },
        }),
        onConflictDoUpdate: (config: { set: Record<string, unknown> }) => ({
          then: async (resolve: (value: unknown) => void, reject: (reason?: unknown) => void) => {
            try {
              if (table !== lumaGuests) throw new Error('unexpected upsert')
              const guests = input.guests
              if (!guests) throw new Error('missing guest store')
              const existing = guests.get(String(values.id))
              if (existing) {
                const previousEmail = existing.email
                Object.assign(existing, config.set)
                if (isSqlCurrentColumn(config.set.email)) existing.email = previousEmail ?? null
              } else {
                guests.set(String(values.id), { ...values })
              }
              resolve(undefined)
            } catch (error) {
              reject(error)
            }
          },
        }),
      }),
    }),
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: async () => {
            if (table !== lumaWebhookDeliveries) throw new Error('unexpected select')
            return [...input.deliveries.values()].map((row) => ({ status: row.status }))
          },
        }),
      }),
    }),
    update: (table: unknown) => ({
      set: (patch: Record<string, unknown>) => ({
        where: () => {
          if (table !== lumaWebhookDeliveries) throw new Error('unexpected update')
          const row = [...input.deliveries.values()][0]
          if (!row) throw new Error('missing delivery row')

          if (patch.status === 'processing') {
            return {
              returning: async () => {
                if (row.status !== 'failed') return []
                Object.assign(row, patch)
                return [{ id: row.id }]
              },
            }
          }

          Object.assign(row, patch)
          return Promise.resolve()
        },
      }),
    }),
  }

  const mocks: Record<string, unknown> = {
    'server-only': {},
    'drizzle-orm': {
      and: (...parts: unknown[]) => ({ parts }),
      eq: (left: unknown, right: unknown) => ({ left, right }),
      sql: Object.assign(
        (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values }),
        { raw: (value: string) => ({ raw: value }) }
      ),
    },
    'next/cache': { revalidatePath: () => {} },
    '@/db': { db },
    '@/db/schema': { lumaEvents, lumaGuests, lumaTickets, lumaWebhookDeliveries },
    '@/lib/passport/eligibility': {
      deriveCity: () => null,
      deriveTrack: () => 'Meetup',
      normalizeEmail: (email: string) => email.trim().toLowerCase(),
    },
  }

  const exports: Record<string, unknown> = {}
  new Function('require', 'exports', compiled)((id: string) => id in mocks ? mocks[id] : require(id), exports)
  return exports as {
    processLumaWebhookBody: (rawBody: string) => Promise<Record<string, unknown>>
  }
}

function isSqlCurrentColumn (value: unknown): boolean {
  return Boolean(
    value &&
    typeof value === 'object' &&
    'strings' in value &&
    Array.isArray((value as { strings?: unknown }).strings)
  )
}

test('failed Luma webhook deliveries are reprocessed on retry', async () => {
  const rawBody = JSON.stringify({ type: 'calendar.person.subscribed', data: { id: 'person-1' } })
  const deliveryId = sha256(rawBody)
  const deliveries = new Map<string, Record<string, unknown>>([
    [deliveryId, {
      id: deliveryId,
      eventType: 'calendar.person.subscribed',
      lumaObjectId: 'person-1',
      payload: JSON.parse(rawBody) as Record<string, unknown>,
      status: 'failed',
      error: 'temporary database outage',
      processedAt: new Date('2026-12-20T09:00:00Z'),
    }],
  ])

  const { processLumaWebhookBody } = loadWebhookModule({ deliveries })
  const result = await processLumaWebhookBody(rawBody)
  const row = deliveries.get(deliveryId)

  assert.deepEqual(result, {
    duplicate: false,
    eventType: 'calendar.person.subscribed',
    objectId: 'person-1',
    status: 'ignored',
  })
  assert.equal(row?.status, 'ignored')
  assert.equal(row?.error, null)
  assert.ok(row?.processedAt instanceof Date)
})

test('Luma webhook guest emails are normalized and not wiped by partial updates', async () => {
  const deliveries = new Map<string, Record<string, unknown>>()
  const guests = new Map<string, Record<string, unknown>>([
    ['guest-existing', {
      id: 'guest-existing',
      eventId: 'event-1',
      email: 'attendee@example.com',
      rawPayload: {},
    }],
  ])
  const { processLumaWebhookBody } = loadWebhookModule({ deliveries, guests })

  await processLumaWebhookBody(JSON.stringify({
    type: 'guest.registered',
    data: {
      id: 'guest-new',
      event_id: 'event-1',
      user_email: 'Builder@Example.COM',
    },
  }))
  await processLumaWebhookBody(JSON.stringify({
    type: 'guest.updated',
    data: {
      id: 'guest-existing',
      event_id: 'event-1',
      user_name: 'Updated Name',
    },
  }))

  assert.equal(guests.get('guest-new')?.email, 'builder@example.com')
  assert.equal(guests.get('guest-existing')?.email, 'attendee@example.com')
})
