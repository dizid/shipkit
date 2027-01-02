// The shared Stripe account sends every app's events to this webhook.
// With no database configured, an event that reaches the store answers 500,
// so a 200 proves that nothing was written.
import { describe, it, expect, beforeAll } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const SECRET = 'whsec_test_secret'
let handler
let stripe

beforeAll(() => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_dummy'
  process.env.STRIPE_WEBHOOK_SECRET = SECRET
  delete process.env.DATABASE_URL
  stripe = require('stripe')('sk_test_dummy')
  handler = require('../stripe-webhook.cjs').handler
})

function send(type, object) {
  const body = JSON.stringify({ id: 'evt_1', type, data: { object } })
  const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: SECRET })
  return handler({ httpMethod: 'POST', body, headers: { 'stripe-signature': signature } })
}

const types = ['checkout.session.completed', 'customer.subscription.updated', 'customer.subscription.deleted']
const objectFor = (metadata) => ({ id: 'obj_1', mode: 'payment', status: 'active', items: { data: [{}] }, metadata })

describe('stripe-webhook app filter', () => {
  it.each(types)('ignores %s from another app', async (type) => {
    const response = await send(type, objectFor({ supabase_user_id: 'other-user' }))
    expect(response.statusCode).toBe(200)
  })

  it.each(types)('still processes %s from LaunchPilot', async (type) => {
    const response = await send(type, objectFor({ app: 'launchpilot', supabase_user_id: 'user-1' }))
    expect(response.statusCode).toBe(500)
  })
})
