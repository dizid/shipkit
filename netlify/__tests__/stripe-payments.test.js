// @vitest-environment node
// T-0737: the LaunchPilot paid path, from the upgrade button's request to the
// tier the webhook stores. Stripe and the database module (utils/db.cjs) are
// fakes injected into require's cache (the functions are CommonJS): nothing
// here talks to Stripe or Neon, creates a checkout or charges anyone.
// Sign-in (T-0951, Neon Auth): tokens are real EdDSA JWTs signed with a
// throwaway key whose JWKS a local HTTP server serves, so utils/auth.cjs
// verifies them for real.
// Lives outside netlify/functions/ so Netlify never mistakes it for a function.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'

const require = createRequire(import.meta.url)

const LAUNCHER_PRICE = 'price_launcher_test'
const PRO_PRICE = 'price_pro_test'
const USER = { id: '6f1c2a3b-4d5e-4f60-8a1b-2c3d4e5f6a7b', email: 'buyer@example.com' }

// ---- Fakes -----------------------------------------------------------------

const stripeCalls = { customers: [], sessions: [], subscriptions: [] }
let webhookEvent = null // what constructEvent returns; null = bad signature

class FakeStripe {
  constructor() {
    this.customers = {
      create: async (params) => { stripeCalls.customers.push(params); return { id: 'cus_new' } }
    }
    this.checkout = {
      sessions: {
        create: async (params) => { stripeCalls.sessions.push(params); return { id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' } }
      }
    }
    this.subscriptions = {
      retrieve: async (id) => {
        stripeCalls.subscriptions.push(id)
        return {
          id,
          items: { data: [{ price: { id: PRO_PRICE }, current_period_end: 1_900_000_000 }] },
          metadata: { supabase_user_id: USER.id, app: 'launchpilot' }
        }
      }
    }
    this.webhooks = {
      constructEvent: () => {
        if (!webhookEvent) throw new Error('No signatures found matching the expected signature for payload.')
        return webhookEvent
      }
    }
  }
}

/** Rows per table, and every write the code made */
const db = { subscriptions: [], payments: [] }
const writes = []
let failWrites = false

function write(entry, apply) {
  writes.push(entry)
  if (failWrites) throw new Error('db down')
  apply()
}

/** In-memory stand-in for netlify/functions/utils/db.cjs (same function names) */
const fakeDb = {
  APP: 'launchpilot',
  isConfigured: () => true,
  getSubscription: async (userId) => db.subscriptions.find((r) => r.user_id === userId && r.app === 'launchpilot') ?? null,
  upsertSubscription: async (userId, data) => write({ table: 'subscriptions', userId, data }, () => {
    const row = db.subscriptions.find((r) => r.user_id === userId && r.app === 'launchpilot')
    if (row) Object.assign(row, data)
    else db.subscriptions.push({ user_id: userId, app: 'launchpilot', ...data })
  }),
  paymentExists: async (id) => db.payments.some((p) => p.provider_payment_id === id),
  insertPayment: async (p) => write({ table: 'payments', ...p }, () => {
    db.payments.push({
      user_id: p.userId, amount: p.amount, status: p.status, provider_payment_id: p.providerPaymentId,
      payment_type: p.paymentType, metadata: p.metadata
    })
  }),
  hasCompletedOneTimePayment: async (userId) =>
    db.payments.some((p) => p.user_id === userId && p.payment_type === 'one_time' && p.status === 'completed')
}

function stubModule(name, exports) {
  const path = require.resolve(name)
  require.cache[path] = { id: path, filename: path, loaded: true, exports }
}

// ---- Sign-in tokens (local JWKS server) ----------------------------------------

let jwksServer
let authOrigin
let signingKey
let goodToken

/** A Neon-Auth-shaped JWT for USER, signed with `key` (default: the served key) */
async function makeToken({ key = signingKey, expiresIn = '15m', issuer = authOrigin } = {}) {
  return new SignJWT({ email: USER.email, role: 'authenticated' })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test-key' })
    .setSubject(USER.id)
    .setIssuer(issuer)
    .setAudience(authOrigin)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key)
}

// ---- Load the functions with the fakes ----------------------------------------

let checkout
let webhook

beforeAll(async () => {
  // Throwaway Ed25519 key; its public half is served as the JWKS
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' })
  signingKey = privateKey
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'EdDSA' }
  jwksServer = createServer((req, res) => {
    if (req.url === '/neondb/auth/.well-known/jwks.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ keys: [jwk] }))
    } else {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise((resolve) => jwksServer.listen(0, '127.0.0.1', resolve))
  authOrigin = `http://127.0.0.1:${jwksServer.address().port}`
  goodToken = await makeToken()

  process.env.STRIPE_SECRET_KEY = 'sk_test_dummy'
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_dummy'
  process.env.NEON_AUTH_URL = `${authOrigin}/neondb/auth`
  process.env.VITE_STRIPE_LAUNCHER_PRICE_ID = LAUNCHER_PRICE
  process.env.VITE_STRIPE_PRO_PRICE_ID = PRO_PRICE
  stubModule('stripe', FakeStripe)
  stubModule('../functions/utils/db.cjs', fakeDb)
  checkout = require('../functions/stripe-checkout.cjs').handler
  webhook = require('../functions/stripe-webhook.cjs').handler
})

afterAll(() => new Promise((resolve) => jwksServer.close(resolve)))

beforeEach(() => {
  stripeCalls.customers.length = 0
  stripeCalls.sessions.length = 0
  stripeCalls.subscriptions.length = 0
  db.subscriptions.length = 0
  db.payments.length = 0
  writes.length = 0
  failWrites = false
  webhookEvent = null
})

function checkoutEvent({ auth = `Bearer ${goodToken}`, body = {}, method = 'POST' } = {}) {
  return {
    httpMethod: method,
    headers: { origin: 'https://launchpilot.dizid.com', ...(auth ? { authorization: auth } : {}) },
    body: JSON.stringify(body)
  }
}

// ---- Checkout -----------------------------------------------------------------

describe('stripe-checkout', () => {
  it('answers 405 to GET and 200 to the CORS preflight', async () => {
    expect((await checkout(checkoutEvent({ method: 'GET' }))).statusCode).toBe(405)
    expect((await checkout(checkoutEvent({ method: 'OPTIONS' }))).statusCode).toBe(200)
  })

  it.each([
    ['no Authorization header', null],
    ['an expired or fake token', 'Bearer bad-token'],
    ['a malformed Authorization header', 'Basic eDp5']
  ])('answers 401 for %s, before any Stripe call', async (_label, auth) => {
    const res = await checkout(checkoutEvent({ auth, body: { priceId: LAUNCHER_PRICE } }))
    expect(res.statusCode).toBe(401)
    expect(stripeCalls.sessions).toHaveLength(0)
    expect(stripeCalls.customers).toHaveLength(0)
  })

  it('answers 401 for a forged, expired or wrong-issuer token, before any Stripe call', async () => {
    const { privateKey: otherKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' })
    const tokens = [
      await makeToken({ key: otherKey }),
      await makeToken({ expiresIn: Math.floor(Date.now() / 1000) - 60 }),
      await makeToken({ issuer: 'https://evil.example' })
    ]
    for (const token of tokens) {
      const res = await checkout(checkoutEvent({ auth: `Bearer ${token}`, body: { priceId: LAUNCHER_PRICE } }))
      expect(res.statusCode).toBe(401)
    }
    expect(stripeCalls.sessions).toHaveLength(0)
  })

  it('sends the buyer back to our own site, whatever the Origin header says (T-1196)', async () => {
    const event = checkoutEvent({ body: { priceId: LAUNCHER_PRICE } })
    event.headers.origin = 'https://evil.example'
    expect((await checkout(event)).statusCode).toBe(200)
    expect(stripeCalls.sessions[0].success_url).toBe('https://launchpilot.dizid.com/dashboard?checkout=success&plan=launcher&session_id={CHECKOUT_SESSION_ID}')
    expect(stripeCalls.sessions[0].cancel_url).toBe('https://launchpilot.dizid.com/pricing?plan=launcher')
  })

  it('rejects a missing or unknown price id with 400', async () => {
    expect((await checkout(checkoutEvent({ body: {} }))).statusCode).toBe(400)
    expect((await checkout(checkoutEvent({ body: { priceId: 'price_someone_else' } }))).statusCode).toBe(400)
    expect(stripeCalls.sessions).toHaveLength(0)
  })

  it('Launcher: a one-time $29 payment session tagged with the user and tier', async () => {
    const res = await checkout(checkoutEvent({ body: { priceId: LAUNCHER_PRICE } }))
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body).url).toMatch(/^https:\/\/checkout\.stripe\.com\//)
    expect(stripeCalls.customers[0]).toMatchObject({ email: USER.email, metadata: { supabase_user_id: USER.id, app: 'launchpilot' } })
    const session = stripeCalls.sessions[0]
    expect(session).toMatchObject({
      customer: 'cus_new',
      mode: 'payment',
      line_items: [{ price: LAUNCHER_PRICE, quantity: 1 }],
      success_url: 'https://launchpilot.dizid.com/dashboard?checkout=success&plan=launcher&session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://launchpilot.dizid.com/pricing?plan=launcher',
      metadata: { supabase_user_id: USER.id, app: 'launchpilot', tier: 'launcher' },
      payment_intent_data: { metadata: { supabase_user_id: USER.id, app: 'launchpilot', tier: 'launcher' } }
    })
    expect(session.subscription_data).toBeUndefined()
  })

  it('Pro: a monthly subscription session whose subscription carries the user id', async () => {
    await checkout(checkoutEvent({ body: { priceId: PRO_PRICE } }))
    expect(stripeCalls.sessions[0]).toMatchObject({
      mode: 'subscription',
      line_items: [{ price: PRO_PRICE, quantity: 1 }],
      metadata: { tier: 'pro' },
      subscription_data: { metadata: { supabase_user_id: USER.id, app: 'launchpilot', tier: 'pro' } }
    })
  })

  it('a failed customer lookup still opens checkout (new customer), as before the Neon move', async () => {
    const original = fakeDb.getSubscription
    fakeDb.getSubscription = async () => { throw new Error('db down') }
    try {
      const res = await checkout(checkoutEvent({ body: { priceId: LAUNCHER_PRICE } }))
      expect(res.statusCode).toBe(200)
      expect(stripeCalls.customers).toHaveLength(1)
    } finally {
      fakeDb.getSubscription = original
    }
  })

  it('reuses the Stripe customer of a returning buyer', async () => {
    db.subscriptions.push({ user_id: USER.id, app: 'launchpilot', stripe_customer_id: 'cus_existing' })
    await checkout(checkoutEvent({ body: { priceId: PRO_PRICE } }))
    expect(stripeCalls.customers).toHaveLength(0)
    expect(stripeCalls.sessions[0].customer).toBe('cus_existing')
  })
})

// ---- Webhook ------------------------------------------------------------------

function webhookRequest(sig = 't=1,v1=test') {
  return { httpMethod: 'POST', headers: sig ? { 'stripe-signature': sig } : {}, body: '{}' }
}

function completedCheckout(overrides) {
  return {
    type: 'checkout.session.completed',
    id: 'evt_1',
    data: {
      object: {
        id: 'cs_test_1',
        customer: 'cus_new',
        amount_total: 2900,
        mode: 'payment',
        payment_intent: 'pi_1',
        subscription: null,
        metadata: { supabase_user_id: USER.id, app: 'launchpilot', tier: 'launcher' },
        ...overrides
      }
    }
  }
}

describe('stripe-webhook', () => {
  it('rejects a missing or wrong signature with 400 and writes nothing', async () => {
    expect((await webhook(webhookRequest(null))).statusCode).toBe(400)
    expect((await webhook(webhookRequest())).statusCode).toBe(400)
    expect(writes).toHaveLength(0)
  })

  it('Launcher purchase: stores tier launcher (one-time) and one payment row', async () => {
    webhookEvent = completedCheckout()
    const res = await webhook(webhookRequest())
    expect(res.statusCode).toBe(200)
    expect(db.subscriptions).toHaveLength(1)
    expect(db.subscriptions[0]).toMatchObject({
      user_id: USER.id, app: 'launchpilot', tier: 'launcher', purchase_type: 'one_time', status: 'active', stripe_customer_id: 'cus_new'
    })
    expect(db.payments).toEqual([expect.objectContaining({ user_id: USER.id, amount: 29, provider_payment_id: 'pi_1', payment_type: 'one_time' })])
  })

  it('a Stripe retry of the same purchase adds no second payment row', async () => {
    webhookEvent = completedCheckout()
    await webhook(webhookRequest())
    await webhook(webhookRequest())
    expect(db.subscriptions).toHaveLength(1)
    expect(db.payments).toHaveLength(1)
  })

  it('Pro subscription: stores tier pro with the price and renewal date from Stripe', async () => {
    webhookEvent = completedCheckout({
      mode: 'subscription', amount_total: 900, payment_intent: null, subscription: 'sub_1',
      metadata: { supabase_user_id: USER.id, app: 'launchpilot', tier: 'pro' }
    })
    await webhook(webhookRequest())
    expect(stripeCalls.subscriptions).toEqual(['sub_1'])
    expect(db.subscriptions[0]).toMatchObject({
      tier: 'pro', purchase_type: 'subscription', stripe_subscription_id: 'sub_1', stripe_price_id: PRO_PRICE,
      current_period_end: new Date(1_900_000_000 * 1000).toISOString()
    })
  })

  // Shapes of Stripe API 2025-03-31 and later (the live account's version is
  // 2025-10-29.clover): period dates sit on the subscription item, and an
  // invoice names its subscription under parent.subscription_details.
  function subscriptionEvent(type, overrides = {}) {
    return {
      type,
      id: 'evt_sub',
      data: {
        object: {
          id: 'sub_1',
          status: 'active',
          cancel_at_period_end: false,
          cancel_at: null,
          canceled_at: null,
          metadata: { supabase_user_id: USER.id, app: 'launchpilot', tier: 'pro' },
          items: { data: [{ price: { id: PRO_PRICE }, current_period_start: 1_897_400_000, current_period_end: 1_900_000_000 }] },
          ...overrides
        }
      }
    }
  }

  it('Pro renewal: stores the new period dates from the subscription item', async () => {
    db.subscriptions.push({ user_id: USER.id, app: 'launchpilot', tier: 'pro', status: 'active' })
    webhookEvent = subscriptionEvent('customer.subscription.updated')
    expect((await webhook(webhookRequest())).statusCode).toBe(200)
    expect(db.subscriptions[0]).toMatchObject({
      tier: 'pro',
      status: 'active',
      current_period_start: new Date(1_897_400_000 * 1000).toISOString(),
      current_period_end: new Date(1_900_000_000 * 1000).toISOString()
    })
  })

  it('still reads the period dates of the older Stripe shape', async () => {
    webhookEvent = subscriptionEvent('customer.subscription.updated', {
      current_period_start: 1_800_000_000, current_period_end: 1_802_600_000, items: { data: [{ price: { id: PRO_PRICE } }] }
    })
    expect((await webhook(webhookRequest())).statusCode).toBe(200)
    expect(db.subscriptions[0].current_period_end).toBe(new Date(1_802_600_000 * 1000).toISOString())
  })

  it('Pro cancelled in the customer portal: marked cancelled, tier kept until the period ends', async () => {
    db.subscriptions.push({ user_id: USER.id, app: 'launchpilot', tier: 'pro', status: 'active' })
    for (const cancel of [{ cancel_at_period_end: true }, { cancel_at: 1_900_000_000 }]) {
      db.subscriptions[0].status = 'active'
      webhookEvent = subscriptionEvent('customer.subscription.updated', { ...cancel, canceled_at: 1_898_000_000 })
      expect((await webhook(webhookRequest())).statusCode).toBe(200)
      expect(db.subscriptions[0]).toMatchObject({ tier: 'pro', status: 'cancelled' })
    }
  })

  it('failed renewal payment: the subscription becomes past_due', async () => {
    db.subscriptions.push({ user_id: USER.id, app: 'launchpilot', tier: 'pro', status: 'active' })
    webhookEvent = {
      type: 'invoice.payment_failed',
      id: 'evt_inv',
      data: { object: { id: 'in_1', parent: { subscription_details: { subscription: 'sub_1' } } } }
    }
    expect((await webhook(webhookRequest())).statusCode).toBe(200)
    expect(db.subscriptions[0].status).toBe('past_due')
  })

  it('subscription ended: back to free', async () => {
    db.subscriptions.push({ user_id: USER.id, app: 'launchpilot', tier: 'pro', status: 'active' })
    webhookEvent = subscriptionEvent('customer.subscription.deleted')
    expect((await webhook(webhookRequest())).statusCode).toBe(200)
    expect(db.subscriptions[0]).toMatchObject({ tier: 'free', status: 'expired' })
  })

  it('another app\'s checkout on the shared Stripe account is acknowledged (200) and ignored', async () => {
    webhookEvent = completedCheckout({ metadata: { app: 'wuxing', product: 'personal_reading' } })
    const res = await webhook(webhookRequest())
    expect(res.statusCode).toBe(200)
    expect(writes).toHaveLength(0)
  })

  it('a database error answers 500 so Stripe retries instead of losing the purchase', async () => {
    webhookEvent = completedCheckout()
    failWrites = true
    expect((await webhook(webhookRequest())).statusCode).toBe(500)
  })
})
