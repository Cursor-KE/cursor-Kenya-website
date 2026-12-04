import { v2 as cloudinary } from 'cloudinary'
import { NextResponse } from 'next/server'
import { requireApprovedAdmin } from '@/lib/auth/session'
import { handleCloudinarySignRequest } from '@/lib/cloudinary/sign-upload'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

export async function POST (request: Request) {
  const result = await handleCloudinarySignRequest(request, {
    env: {
      CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
      CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
      CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
    },
    now: Date.now,
    requireAdmin: requireApprovedAdmin,
    signRequest: (params, apiSecret) => cloudinary.utils.api_sign_request(params, apiSecret),
  })

  return NextResponse.json(result.body, { status: result.status })
}
