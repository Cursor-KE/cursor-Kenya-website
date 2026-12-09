/**
 * Rebuilds lost `images` rows for the public gallery from the Cloudinary gallery folder.
 *
 *   pnpm gallery:reseed            dry run: list what would be inserted, write nothing
 *   pnpm gallery:reseed --write    insert the missing rows (additive only, safe to re-run)
 *
 * Source folder: CLOUDINARY_GALLERY_PREFIX, default `cursor-kenya/gallery`. The showcase
 * folder is never read. A Cloudinary asset counts as already present when an `images` row
 * has the same `public_id`, so re-running inserts nothing. Nothing is updated or deleted.
 *
 * Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET and DATABASE_URL
 * (or DIRECT_URL) in the environment. Prints counts and public ids only, never credentials.
 */
import { v2 as cloudinary } from 'cloudinary'
import { nanoid } from 'nanoid'
import { getCloudinaryGalleryFolder } from '../lib/cloudinary/folder.ts'

const write = process.argv.includes('--write')
const folder = getCloudinaryGalleryFolder()

type Asset = {
  public_id: string
  secure_url: string
  width?: number
  height?: number
  created_at?: string
  context?: { custom?: { alt?: string } }
}

type DbRow = { id: string, public_id: string, sort_order: number | null }

function requireEnv (name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    console.error(`Missing ${name}`)
    process.exit(1)
  }
  return value
}

async function listGalleryAssets (): Promise<Asset[]> {
  cloudinary.config({
    cloud_name: requireEnv('CLOUDINARY_CLOUD_NAME'),
    api_key: requireEnv('CLOUDINARY_API_KEY'),
    api_secret: requireEnv('CLOUDINARY_API_SECRET'),
  })
  const assets: Asset[] = []
  let nextCursor: string | undefined
  do {
    const page = (await cloudinary.api.resources({
      resource_type: 'image',
      type: 'upload',
      prefix: `${folder}/`,
      max_results: 500,
      context: true,
      ...(nextCursor ? { next_cursor: nextCursor } : {}),
    })) as { resources?: Asset[], next_cursor?: string }
    assets.push(...(page.resources ?? []))
    nextCursor = page.next_cursor
  } while (nextCursor)
  // Oldest first, so the newest photo gets the highest sort_order (the pages order by sort_order desc).
  return assets.sort((a, b) =>
    new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime()
  )
}

type Runner = {
  select: () => Promise<DbRow[]>
  insert: (rows: Array<{ id: string, publicId: string, secureUrl: string, alt: string, width: number | null, height: number | null, sortOrder: number }>) => Promise<number>
  close: () => Promise<void>
}

async function openDb (): Promise<Runner> {
  const url = process.env.DIRECT_URL?.trim() || requireEnv('DATABASE_URL')
  const { default: postgres } = await import('postgres')
  const sql = postgres(url, { max: 1, prepare: false })
  return {
    select: async () => (await sql<DbRow[]>`select id, public_id, sort_order from images`),
    insert: async (rows) => {
      let n = 0
      for (const r of rows) {
        const res = await sql`
          insert into images (id, public_id, secure_url, alt, width, height, sort_order)
          select ${r.id}, ${r.publicId}, ${r.secureUrl}, ${r.alt}, ${r.width}, ${r.height}, ${r.sortOrder}
          where not exists (select 1 from images where public_id = ${r.publicId})
          returning id`
        n += res.length
      }
      return n
    },
    close: async () => { await sql.end() },
  }
}

const assets = await listGalleryAssets()
const db = await openDb()
try {
  const existing = await db.select()
  const existingPublicIds = new Set(existing.map((r) => r.public_id))
  const missing = assets.filter((a) => !existingPublicIds.has(a.public_id))

  // Continue after the highest existing sort_order, so re-runs that add newer assets sort them first.
  const base = existing.reduce((m, r) => Math.max(m, r.sort_order ?? 0), 0)
  const toInsert = missing.map((a, i) => ({
    id: nanoid(),
    publicId: a.public_id,
    secureUrl: a.secure_url,
    alt: a.context?.custom?.alt ?? '',
    width: typeof a.width === 'number' ? a.width : null,
    height: typeof a.height === 'number' ? a.height : null,
    sortOrder: base + i + 1,
  }))

  let inserted = 0
  if (write && toInsert.length > 0) {
    inserted = await db.insert(toInsert)
  }

  console.log(JSON.stringify({
    mode: write ? 'write' : 'dry-run',
    cloudinaryFolder: folder,
    cloudinaryAssets: assets.length,
    dbImageRowsBefore: existing.length,
    alreadyInDb: assets.length - missing.length,
    missingInDb: missing.length,
    inserted,
  }, null, 2))
  for (const r of toInsert) {
    console.log(`${write ? 'insert' : 'would insert'}\t${r.publicId}`)
  }
} finally {
  await db.close()
}
