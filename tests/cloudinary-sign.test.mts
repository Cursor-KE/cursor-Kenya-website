import assert from 'node:assert/strict'
import test from 'node:test'
import { handleCloudinarySignRequest, type CloudinarySignDeps } from '../lib/cloudinary/sign-upload.ts'

const configuredEnv = {
  CLOUDINARY_CLOUD_NAME: 'cloud',
  CLOUDINARY_API_KEY: 'key',
  CLOUDINARY_API_SECRET: 'secret',
}

function deps (overrides: Partial<CloudinarySignDeps> = {}): CloudinarySignDeps {
  return {
    env: configuredEnv,
    getUploadFolder: (kind) => `cursor-kenya/${kind}`,
    now: () => Date.parse('2026-12-04T11:00:00.000Z'),
    requireAdmin: async () => ({ user: { id: 'admin_1' } }),
    signRequest: (params, apiSecret) => `${params.folder}:${params.timestamp}:${apiSecret}`,
    ...overrides,
  }
}

function jsonRequest (body: unknown) {
  return new Request('https://cursorkenya.com/api/cloudinary/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('cloudinary signing requires an authenticated admin before exposing configuration', async () => {
  const result = await handleCloudinarySignRequest(
    jsonRequest({ kind: 'gallery' }),
    deps({
      env: {},
      requireAdmin: async () => {
        throw new Error('SESSION_UNAUTHORIZED')
      },
    })
  )

  assert.equal(result.status, 401)
  assert.deepEqual(result.body, { error: 'You must be signed in to upload images.' })
})

test('cloudinary signing rejects non-approved admins', async () => {
  const result = await handleCloudinarySignRequest(
    jsonRequest({ kind: 'gallery' }),
    deps({
      requireAdmin: async () => {
        throw new Error('ADMIN_FORBIDDEN')
      },
    })
  )

  assert.equal(result.status, 403)
  assert.deepEqual(result.body, { error: 'You do not have permission to upload images.' })
})

test('cloudinary signing returns scoped upload parameters for approved admins', async () => {
  const result = await handleCloudinarySignRequest(
    jsonRequest({ kind: 'showcase' }),
    deps()
  )

  assert.equal(result.status, 200)
  assert.deepEqual(result.body, {
    cloudName: 'cloud',
    apiKey: 'key',
    timestamp: 1796382000,
    signature: 'cursor-kenya/showcase:1796382000:secret',
    folder: 'cursor-kenya/showcase',
    kind: 'showcase',
  })
})

test('cloudinary signing defaults unknown upload kinds to gallery', async () => {
  const result = await handleCloudinarySignRequest(
    new Request('https://cursorkenya.com/api/cloudinary/sign?kind=profile', { method: 'POST' }),
    deps()
  )

  assert.equal(result.status, 200)
  if (!('kind' in result.body)) assert.fail('Expected signed upload response')
  assert.equal(result.body.kind, 'gallery')
  assert.equal(result.body.folder, 'cursor-kenya/gallery')
})
