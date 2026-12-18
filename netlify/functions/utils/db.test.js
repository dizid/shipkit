// @vitest-environment node
// T-0951: the SQL that utils/db.cjs sends to Neon (driver faked; no network).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

/** Every query the module ran: { text, params } */
const queries = []
let nextRows = []

const fakeSql = {
  query: async (text, params) => {
    queries.push({ text: text.replace(/\s+/g, ' ').trim(), params })
    return nextRows
  }
}

let db

beforeAll(() => {
  process.env.DATABASE_URL = 'postgresql://user:pw@example.invalid/neondb'
  const path = require.resolve('@neondatabase/serverless')
  require.cache[path] = { id: path, filename: path, loaded: true, exports: { neon: () => fakeSql } }
  db = require('./db.cjs')
})

beforeEach(() => {
  queries.length = 0
  nextRows = []
})

describe('upsertSubscription', () => {
  it('writes only the given columns, keyed on (user_id, app), with parameters', async () => {
    await db.upsertSubscription('u1', { tier: 'launcher', status: 'active', purchase_type: 'one_time' })
    expect(queries).toHaveLength(1)
    const { text, params } = queries[0]
    expect(text).toBe(
      'insert into subscriptions (user_id, app, tier, status, purchase_type) values ($1, $2, $3, $4, $5) ' +
      'on conflict (user_id, app) do update set tier = excluded.tier, status = excluded.status, ' +
      'purchase_type = excluded.purchase_type, updated_at = now()'
    )
    expect(params).toEqual(['u1', 'launchpilot', 'launcher', 'active', 'one_time'])
  })

  it('ignores keys that are not subscription columns (no SQL from input names)', async () => {
    await db.upsertSubscription('u1', { tier: 'pro', 'id; drop table x': 1, user_id: 'someone-else' })
    expect(queries[0].text).not.toContain('drop')
    expect(queries[0].params).toEqual(['u1', 'launchpilot', 'pro'])
  })

  it('keeps null values (e.g. clearing stripe_subscription_id on cancel)', async () => {
    await db.upsertSubscription('u1', { stripe_subscription_id: null })
    expect(queries[0].params).toEqual(['u1', 'launchpilot', null])
  })
})

describe('reads and inserts', () => {
  it('counts AI usage per user or for everyone', async () => {
    nextRows = [{ n: 7 }]
    const since = new Date('2026-12-01T00:00:00Z')
    expect(await db.countAiUsage({ userId: 'u1', since })).toBe(7)
    expect(queries[0].params).toEqual(['launchpilot', 'u1', '2026-12-01T00:00:00.000Z'])
    await db.countAiUsage({ since })
    expect(queries[1].text).not.toContain('user_id')
  })

  it('reports a waitlist e-mail that was already there as a duplicate', async () => {
    nextRows = []
    expect(await db.insertWaitlist({ email: 'a@example.com' })).toEqual({ duplicate: true })
    nextRows = [{ id: 'x' }]
    expect(await db.insertWaitlist({ email: 'b@example.com', source: 'hero' })).toEqual({ duplicate: false })
    expect(queries[1].params).toEqual(['b@example.com', 'hero', null, null, null])
  })

  it('stores payment metadata as JSON and skips a duplicate payment id', async () => {
    await db.insertPayment({ userId: 'u1', amount: 29, status: 'completed', providerPaymentId: 'pi_1', paymentType: 'one_time', metadata: { tier: 'launcher' } })
    expect(queries[0].text).toContain('on conflict (provider_payment_id) do nothing')
    expect(queries[0].params).toEqual(['u1', 29, 'completed', 'pi_1', 'one_time', '{"tier":"launcher"}'])
  })
})
