import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'
import * as config from '../lib/passport/config.ts'
import * as eligibility from '../lib/passport/eligibility.ts'

const require = createRequire(import.meta.url)
const route = readFileSync(new URL('../app/api/passport/card/[size]/route.tsx', import.meta.url), 'utf8')
const compiled = ts.transpileModule(route, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText

function loadRoute (input: { title: string; city: string | null; isPublic?: boolean; owner?: boolean }) {
  const handlers: Record<string, unknown> = {}
  const mocks: Record<string, unknown> = {
    '@/db': {
      db: {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ id: 'fixture-id', handle: 'sample_builder', email: 'fixture@example.invalid', isPublic: input.isPublic ?? true }],
            }),
          }),
        }),
      },
    },
    '@/db/schema': { passportProfiles: { handle: {} } },
    '@/lib/passport/config': config,
    '@/lib/passport/eligibility': eligibility,
    '@/lib/passport/session': { getPassportProfile: async () => input.owner ? { id: 'fixture-id' } : null },
    '@/lib/passport/stamps': {
      getStampsForEmail: async () => [{
        eventId: 'sample-event',
        title: input.title,
        city: input.city,
        startAt: new Date('2026-12-10T13:00:00Z'),
        track: 'Builders',
      }],
    },
    '@/components/passport/stamp-mark': { stampColor: () => '#ff7a40' },
  }
  // Use the real Next.js PNG renderer. Only mock repository modules that supply data.
  new Function('require', 'exports', compiled)((id: string) => id in mocks ? mocks[id] : require(id), handlers)
  return handlers.GET as (request: Request, context: { params: Promise<{ size: string }> }) => Promise<Response>
}

function requestCard (size: string, eventId = 'sample-event') {
  return [
    new Request(`http://localhost/api/passport/card/${size}?handle=sample_builder&eventId=${eventId}`),
    { params: Promise.resolve({ size }) },
  ] as const
}

const fixtures = [
  { slug: 'city', title: 'Build Kenya Meetup', city: 'Nairobi' },
  { slug: 'no-city', title: 'Build Kenya Meetup', city: null },
  { slug: 'long-title', title: 'Building Better Web Tools for Local Developer Communities', city: 'Mombasa' },
]

for (const [size, { width, height }] of Object.entries(config.SHARE_CARD_SIZES)) {
  for (const fixture of fixtures) {
    test(`${size} renders a complete ${fixture.slug} PNG`, async () => {
      const response = await loadRoute(fixture)(...requestCard(size))
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'image/png')
      // Layout failures may surface only when the PNG stream is consumed.
      const png = Buffer.from(await response.arrayBuffer())
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
      assert.equal(png.readUInt32BE(16), width)
      assert.equal(png.readUInt32BE(20), height)
      assert.equal(png.subarray(-12).toString('hex'), '0000000049454e44ae426082')
      if (process.env.PASSPORT_SAVE_TEST_PNGS === '1') {
        writeFileSync(join(tmpdir(), `passport-${size}-${fixture.slug}.png`), png)
      }
    })
  }
}

test('unknown size, missing stamp and unauthorized private profile stay unavailable', async () => {
  const publicRoute = loadRoute(fixtures[0])
  assert.equal((await publicRoute(...requestCard('unknown'))).status, 404)
  assert.equal((await publicRoute(...requestCard('linkedin', 'unknown-event'))).status, 404)
  const privateRoute = loadRoute({ ...fixtures[0], isPublic: false })
  assert.equal((await privateRoute(...requestCard('linkedin'))).status, 404)
})
