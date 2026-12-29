import { createHmac } from 'node:crypto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import {
  hasLumaWebhookRouteToken,
  hasLumaWebhookSignatureSecret,
  verifyLumaWebhookSignature,
  verifyLumaWebhookToken,
} from '../lib/luma/webhook-auth.ts'

const originalSecret = process.env.LUMA_WEBHOOK_SECRET
const originalToken = process.env.LUMA_WEBHOOK_ROUTE_TOKEN

afterEach(() => {
  if (originalSecret === undefined) delete process.env.LUMA_WEBHOOK_SECRET
  else process.env.LUMA_WEBHOOK_SECRET = originalSecret

  if (originalToken === undefined) delete process.env.LUMA_WEBHOOK_ROUTE_TOKEN
  else process.env.LUMA_WEBHOOK_ROUTE_TOKEN = originalToken
})

function signedRequest (body: string, secret: string, timestamp = Math.floor(Date.now() / 1000).toString()): Request {
  const id = 'msg_123'
  const signature = createHmac('sha256', Buffer.from(secret))
    .update(`${id}.${timestamp}.${body}`)
    .digest('base64')

  return new Request('https://example.com/webhook', {
    method: 'POST',
    headers: {
      'webhook-id': id,
      'webhook-timestamp': timestamp,
      'webhook-signature': `v1,${signature}`,
    },
    body,
  })
}

test('Luma webhook auth helpers fail closed when credentials are missing', () => {
  delete process.env.LUMA_WEBHOOK_SECRET
  delete process.env.LUMA_WEBHOOK_ROUTE_TOKEN

  const request = new Request('https://example.com/webhook?token=route-secret')

  assert.equal(hasLumaWebhookSignatureSecret(), false)
  assert.equal(hasLumaWebhookRouteToken(), false)
  assert.equal(verifyLumaWebhookSignature(request, '{"ok":true}'), false)
  assert.equal(verifyLumaWebhookToken(request), false)
})

test('Luma webhook route token accepts query, header and bearer values', () => {
  process.env.LUMA_WEBHOOK_ROUTE_TOKEN = 'route-secret'

  assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook?token=route-secret')), true)
  assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook', { headers: { 'x-webhook-token': 'route-secret' } })), true)
  assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook', { headers: { authorization: 'Bearer route-secret' } })), true)
  assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook?token=wrong')), false)
})

test('Luma webhook signature requires configured secret and matching signed body', () => {
  const rawSecret = 'luma-webhook-secret'
  const body = '{"type":"event.updated","data":{"id":"evt_1"}}'
  process.env.LUMA_WEBHOOK_SECRET = `whsec_${Buffer.from(rawSecret).toString('base64')}`

  assert.equal(hasLumaWebhookSignatureSecret(), true)
  assert.equal(verifyLumaWebhookSignature(signedRequest(body, rawSecret), body), true)
  assert.equal(verifyLumaWebhookSignature(signedRequest(body, rawSecret), '{"type":"event.updated","data":{"id":"evt_2"}}'), false)
})

test('Luma webhook signature rejects stale timestamps', () => {
  const rawSecret = 'luma-webhook-secret'
  const body = '{"type":"event.updated","data":{"id":"evt_1"}}'
  const staleTimestamp = Math.floor((Date.now() - 10 * 60 * 1000) / 1000).toString()
  process.env.LUMA_WEBHOOK_SECRET = `whsec_${Buffer.from(rawSecret).toString('base64')}`

  assert.equal(verifyLumaWebhookSignature(signedRequest(body, rawSecret, staleTimestamp), body), false)
})
