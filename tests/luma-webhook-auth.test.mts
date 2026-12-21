import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import {
  hasLumaWebhookVerificationConfigured,
  verifyLumaWebhookSignature,
  verifyLumaWebhookToken,
} from '../lib/luma/webhook-auth.ts'

type WebhookEnv = {
  LUMA_WEBHOOK_ROUTE_TOKEN?: string
  LUMA_WEBHOOK_SECRET?: string
}

function withWebhookEnv (env: WebhookEnv, fn: () => void) {
  const previous = {
    LUMA_WEBHOOK_ROUTE_TOKEN: process.env.LUMA_WEBHOOK_ROUTE_TOKEN,
    LUMA_WEBHOOK_SECRET: process.env.LUMA_WEBHOOK_SECRET,
  }
  try {
    delete process.env.LUMA_WEBHOOK_ROUTE_TOKEN
    delete process.env.LUMA_WEBHOOK_SECRET
    if (env.LUMA_WEBHOOK_ROUTE_TOKEN) process.env.LUMA_WEBHOOK_ROUTE_TOKEN = env.LUMA_WEBHOOK_ROUTE_TOKEN
    if (env.LUMA_WEBHOOK_SECRET) process.env.LUMA_WEBHOOK_SECRET = env.LUMA_WEBHOOK_SECRET
    fn()
  } finally {
    if (previous.LUMA_WEBHOOK_ROUTE_TOKEN === undefined) delete process.env.LUMA_WEBHOOK_ROUTE_TOKEN
    else process.env.LUMA_WEBHOOK_ROUTE_TOKEN = previous.LUMA_WEBHOOK_ROUTE_TOKEN
    if (previous.LUMA_WEBHOOK_SECRET === undefined) delete process.env.LUMA_WEBHOOK_SECRET
    else process.env.LUMA_WEBHOOK_SECRET = previous.LUMA_WEBHOOK_SECRET
  }
}

test('Luma webhook writes require at least one configured verifier', () => {
  withWebhookEnv({}, () => {
    assert.equal(hasLumaWebhookVerificationConfigured(), false)
  })
  withWebhookEnv({ LUMA_WEBHOOK_ROUTE_TOKEN: ' ', LUMA_WEBHOOK_SECRET: ' ' }, () => {
    assert.equal(hasLumaWebhookVerificationConfigured(), false)
  })
  withWebhookEnv({ LUMA_WEBHOOK_ROUTE_TOKEN: 'route-secret' }, () => {
    assert.equal(hasLumaWebhookVerificationConfigured(), true)
  })
  withWebhookEnv({ LUMA_WEBHOOK_SECRET: 'whsec_d2ViaG9vay1zZWNyZXQ=' }, () => {
    assert.equal(hasLumaWebhookVerificationConfigured(), true)
  })
})

test('Luma webhook route tokens can be supplied by query, header or bearer auth', () => {
  withWebhookEnv({ LUMA_WEBHOOK_ROUTE_TOKEN: 'route-secret' }, () => {
    assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook?token=route-secret')), true)
    assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook', {
      headers: { 'x-webhook-token': 'route-secret' },
    })), true)
    assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook', {
      headers: { authorization: 'Bearer route-secret' },
    })), true)
    assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook?token=wrong')), false)
    assert.equal(verifyLumaWebhookToken(new Request('https://example.com/webhook')), false)
  })
})

test('Luma webhook Svix signatures verify against the raw body', () => {
  const key = Buffer.from('webhook-secret')
  const secret = `whsec_${key.toString('base64')}`
  const body = '{"type":"event.created","data":{}}'
  const id = 'msg_123'
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signed = `${id}.${timestamp}.${body}`
  const signature = createHmac('sha256', key).update(signed).digest('base64')

  withWebhookEnv({ LUMA_WEBHOOK_SECRET: secret }, () => {
    const request = new Request('https://example.com/webhook', {
      headers: {
        'webhook-id': id,
        'webhook-timestamp': timestamp,
        'webhook-signature': `v1,${signature}`,
      },
    })
    assert.equal(verifyLumaWebhookSignature(request, body), true)
    assert.equal(verifyLumaWebhookSignature(request, '{"tampered":true}'), false)
  })
})
