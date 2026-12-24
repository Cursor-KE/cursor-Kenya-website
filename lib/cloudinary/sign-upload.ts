import { getCloudinaryUploadFolder, type CloudinaryUploadKind } from '@/lib/cloudinary/folder'

type CloudinarySignEnv = {
  CLOUDINARY_CLOUD_NAME?: string
  CLOUDINARY_API_KEY?: string
  CLOUDINARY_API_SECRET?: string
}

export type CloudinarySignDeps = {
  env: CloudinarySignEnv
  getUploadFolder?: (kind: CloudinaryUploadKind) => string
  now: () => number
  requireAdmin: () => Promise<unknown>
  signRequest: (params: Record<string, string | number>, apiSecret: string) => string
}

type CloudinarySignBody = {
  cloudName: string
  apiKey: string
  timestamp: number
  signature: string
  folder: string
  kind: CloudinaryUploadKind
}

type CloudinarySignErrorBody = {
  error: string
}

export type CloudinarySignResult = {
  body: CloudinarySignBody | CloudinarySignErrorBody
  status: number
}

function parseKind (value: unknown): CloudinaryUploadKind {
  return value === 'showcase' ? 'showcase' : 'gallery'
}

function authFailureResponse (error: unknown): CloudinarySignResult | null {
  const message = error instanceof Error ? error.message : String(error)

  if (message === 'SESSION_UNAUTHORIZED') {
    return { body: { error: 'You must be signed in to upload images.' }, status: 401 }
  }

  if (message === 'ADMIN_APPROVAL_REQUIRED' || message === 'ADMIN_FORBIDDEN') {
    return { body: { error: 'You do not have permission to upload images.' }, status: 403 }
  }

  if (message === 'SESSION_DB_UNAVAILABLE') {
    return { body: { error: 'Authentication is temporarily unavailable.' }, status: 503 }
  }

  return null
}

async function readUploadKind (request: Request): Promise<CloudinaryUploadKind> {
  try {
    if (request.headers.get('content-type')?.includes('application/json')) {
      const body = await request.json() as { kind?: unknown }
      return parseKind(body?.kind)
    }

    const url = new URL(request.url)
    return parseKind(url.searchParams.get('kind'))
  } catch {
    return 'gallery'
  }
}

export async function handleCloudinarySignRequest (
  request: Request,
  deps: CloudinarySignDeps
): Promise<CloudinarySignResult> {
  try {
    await deps.requireAdmin()
  } catch (error) {
    const authFailure = authFailureResponse(error)
    if (authFailure) return authFailure
    throw error
  }

  const cloudName = deps.env.CLOUDINARY_CLOUD_NAME
  const apiKey = deps.env.CLOUDINARY_API_KEY
  const apiSecret = deps.env.CLOUDINARY_API_SECRET
  if (!cloudName || !apiKey || !apiSecret) {
    return { body: { error: 'Cloudinary is not configured' }, status: 503 }
  }

  const kind = await readUploadKind(request)
  const folder = (deps.getUploadFolder ?? getCloudinaryUploadFolder)(kind)
  const timestamp = Math.round(deps.now() / 1000)
  const signature = deps.signRequest({ timestamp, folder }, apiSecret)

  return {
    body: {
      cloudName,
      apiKey,
      timestamp,
      signature,
      folder,
      kind,
    },
    status: 200,
  }
}
