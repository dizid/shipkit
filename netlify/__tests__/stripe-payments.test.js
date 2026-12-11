// @vitest-environment node
// T-0737: the LaunchPilot paid path, from the upgrade button's request to the
// tier the webhook stores. Stripe and Supabase are fakes injected into
// require's cache (the functions are CommonJS): nothing here talks to Stripe
// or Supabase, creates a checkout or charges anyone.
// Lives outside netlify/functions/ so Netlify never mistakes it for a function.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const LAUNCHER_PRICE = 'price_launcher_test'
const PRO_PRICE = 'price_pro_test'
const USER = { id: 'user-123', email: 'buyer@example.com' }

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
        return { id, current_period_end: 1_900_000_000, items: { data: [{ price: { id: PRO_PRICE } }] }, metadata: {} }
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

function fakeQuery(table) {
  const filters = {}
  let pendingWrite = null
  const rows = () => db[table].filter((row) => Object.entries(filters).every(([k, v]) => row[k] === v))
  const finishWrite = () => {
    writes.push({ table, ...pendingWrite })
    if (failWrites) return { error: new Error('db down') }
    if (pendingWrite.op === 'insert') db[table].push(...pendingWrite.rows)
    if (pendingWrite.op === 'update') rows().forEach((row) => Object.assign(row, pendingWrite.record))
    return { error: null }
  }
  const query = {
    select: () => query,
    eq: (col, val) => {
      filters[col] = val
      // update(...).eq('id', x) is the end of an update chain
      return pendingWrite?.op === 'update' ? Promise.resolve(finishWrite()) : query
    },
    limit: () => Promise.resolve({ data: rows(), error: null }),
    single: () => Promise.resolve(rows()[0] ? { data: rows()[0], error: null } : { data: null, error: { code: 'PGRST116' } }),
    maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
    update: (record) => { pendingWrite = { op: 'update', record }; return query },
    insert: (newRows) => { pendingWrite = { op: 'insert', rows: newRows }; return Promise.resolve(finishWrite()) }
  }
  return query
}

const fakeSupabase = {
  auth: {
    getUser: async (token) => token === 'good-token'
      ? { data: { user: USER }, error: null }
      : { data: null, error: { message: 'invalid JWT' } }
  },
  from: (table) => fakeQuery(table)
}

function stubModule(name, exports) {
  const path = require.resolve(name)
  require.cache[path] = { id: path, filename: path, loaded: true, exports }
}

// ---- Load the functions with the fakes ----------------------------------------

let checkout
let webhook

beforeAll(() => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_dummy'
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_dummy'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-dummy'
  process.env.VITE_SUPABASE_URL = 'https://example.supabase.co'
  process.env.VITE_STRIPE_LAUNCHER_PRICE_ID = LAUNCHER_PRICE
  process.env.VITE_STRIPE_PRO_PRICE_ID = PRO_PRICE
  stubModule('stripe', FakeStripe)
  stubModule('@supabase/supabase-js', { createClient: () => fakeSupabase })
  checkout = require('../functions/stripe-checkout.cjs').handler
  webhook = require('../functions/stripe-webhook.cjs').handler
})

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

function checkoutEvent({ auth = 'Bearer good-token', body = {}, method = 'POST' } = {}) {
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
      success_url: 'https://launchpilot.dizid.com/dashboard?checkout=success',
      cancel_url: 'https://launchpilot.dizid.com/pricing',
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

  it('reuses the Stripe customer of a returning buyer', async () => {
    db.subscriptions.push({ id: 1, user_id: USER.id, app: 'launchpilot', stripe_customer_id: 'cus_existing' })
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
