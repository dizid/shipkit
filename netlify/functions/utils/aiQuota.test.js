// @vitest-environment node
// T-0651: claude-proxy's quota check (per-user monthly limit, daily ceiling
// for all users, fails closed).
import { describe, it, expect, vi } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { checkAiQuota, TIER_LIMITS, GLOBAL_DAILY_AI_CAP } = require('./aiQuota.cjs')

/**
 * Fake utils/db.cjs: answers the two ai_usage counts and the tier lookup.
 * `userCount`/`todayCount` are numbers, or an Error to simulate a failed query.
 */
function fakeDb({ userCount = 0, todayCount = 0, tier = null, calls = [], configured = true } = {}) {
  return {
    isConfigured: () => configured,
    async countAiUsage({ userId, since }) {
      calls.push({ ...(userId ? { userId } : {}), since: since.toISOString() })
      // with a user id = this user's month count, without = everyone's today
      const value = userId ? userCount : todayCount
      if (value instanceof Error) throw value
      return value
    },
    async getSubscription() {
      return tier ? { tier } : null
    },
  }
}

const now = new Date('2026-11-27T15:00:00Z')

describe('checkAiQuota', () => {
  it('allows a free user under both limits, and counts from the start of the UTC month and day', async () => {
    const calls = []
    expect(await checkAiQuota(fakeDb({ userCount: 3, todayCount: 10, calls }), 'u1', now)).toEqual({ allowed: true })
    expect(calls).toContainEqual({ userId: 'u1', since: '2026-11-01T00:00:00.000Z' })
    expect(calls).toContainEqual({ since: '2026-11-27T00:00:00.000Z' })
  })

  it('refuses a free user at the monthly limit with the quota details', async () => {
    const result = await checkAiQuota(fakeDb({ userCount: TIER_LIMITS.free }), 'u1', now)
    expect(result.allowed).toBe(false)
    expect(result.status).toBe(429)
    expect(result.body.quota).toMatchObject({ used: TIER_LIMITS.free, limit: TIER_LIMITS.free, tier: 'free' })
  })

  it('gives a paid tier its higher limit', async () => {
    expect(await checkAiQuota(fakeDb({ userCount: 100, tier: 'pro' }), 'u1', now)).toEqual({ allowed: true })
  })

  it('refuses everyone once the daily ceiling for all users is reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const result = await checkAiQuota(fakeDb({ userCount: 0, todayCount: GLOBAL_DAILY_AI_CAP, tier: 'pro' }), 'u1', now)
    expect(result).toMatchObject({ allowed: false, status: 429 })
  })

  it('fails closed when a count fails, the client throws, there is no client or no DATABASE_URL', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await checkAiQuota(fakeDb({ userCount: new Error('db down') }), 'u1', now)).toMatchObject({ allowed: false, status: 503 })
    expect(await checkAiQuota(fakeDb({ todayCount: new Error('db down') }), 'u1', now)).toMatchObject({ allowed: false, status: 503 })
    const throwing = { isConfigured: () => true, countAiUsage() { throw new Error('boom') }, getSubscription: async () => null }
    expect(await checkAiQuota(throwing, 'u1', now)).toMatchObject({ allowed: false, status: 503 })
    expect(await checkAiQuota(null, 'u1', now)).toMatchObject({ allowed: false, status: 503 })
    expect(await checkAiQuota(fakeDb({ configured: false }), 'u1', now)).toMatchObject({ allowed: false, status: 503 })
  })

  it('treats a failed tier lookup as the free tier', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = { ...fakeDb({ userCount: TIER_LIMITS.free }), getSubscription: async () => { throw new Error('db down') } }
    expect(await checkAiQuota(db, 'u1', now)).toMatchObject({ allowed: false, status: 429, body: { quota: { tier: 'free' } } })
  })
})
