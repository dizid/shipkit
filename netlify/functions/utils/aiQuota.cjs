// AI quota check for claude-proxy (T-0651).
// Sign-up is free, so the per-user monthly limit alone doesn't bound Marc's
// Anthropic bill: there is also a ceiling for all users together per UTC day.
// Fails CLOSED: if usage can't be counted, no AI call is made (before, a
// failed count or a missing database client let every request through).
// Counts come from the existing ai_usage rows (one per answered call, written
// by claude-proxy's trackAIUsage), so no new table.
// Since T-0951 the counts come from Neon through utils/db.cjs (was Supabase).

const TIER_LIMITS = { free: 40, launcher: 400, pro: 400 }

// All LaunchPilot users together per UTC day. Haiku 4.5 with input capped at
// 100k chars and output at 4,096 tokens is ~$0.045 per call at most, so 100
// calls is ~$4.50 a day in the worst case (a normal call is ~$0.01).
const GLOBAL_DAILY_AI_CAP = 100

/**
 * Decide whether this user may make one more AI call now.
 * @param {object|null} db - utils/db.cjs (or a test fake): isConfigured, countAiUsage, getSubscription
 * @param {string} userId - verified user id
 * @param {Date} [now]
 * @returns {Promise<{allowed: true} | {allowed: false, status: number, body: object}>}
 */
async function checkAiQuota(db, userId, now = new Date()) {
  if (!db || !db.isConfigured()) {
    console.error('[aiQuota] Database not configured: refusing AI call (fail closed)')
    return { allowed: false, status: 503, body: { error: 'AI generation is unavailable right now. Please try again later.' } }
  }

  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))

  let userMonthCount
  let allTodayCount
  let subscription
  try {
    [userMonthCount, allTodayCount, subscription] = await Promise.all([
      db.countAiUsage({ userId, since: startOfMonth }),
      db.countAiUsage({ since: startOfDay }),
      // A failed subscription lookup counts as the free tier (the lowest limit).
      Promise.resolve()
        .then(() => db.getSubscription(userId))
        .catch((err) => {
          console.error('[aiQuota] Subscription lookup failed, using free tier:', err.message)
          return null
        }),
    ])
  } catch (err) {
    console.error('[aiQuota] Usage count failed: refusing AI call (fail closed)', err.message)
    return { allowed: false, status: 503, body: { error: 'AI generation is unavailable right now. Please try again later.' } }
  }

  if (typeof userMonthCount !== 'number' || typeof allTodayCount !== 'number') {
    console.error('[aiQuota] Usage count was not a number: refusing AI call (fail closed)')
    return { allowed: false, status: 503, body: { error: 'AI generation is unavailable right now. Please try again later.' } }
  }

  if (allTodayCount >= GLOBAL_DAILY_AI_CAP) {
    console.error('[aiQuota] Global daily AI cap reached:', allTodayCount)
    return { allowed: false, status: 429, body: { error: 'AI generation is busy for today. Please try again tomorrow.' } }
  }

  const tier = subscription?.tier || 'free'
  const limit = TIER_LIMITS[tier] || TIER_LIMITS.free
  if (userMonthCount >= limit) {
    return {
      allowed: false,
      status: 429,
      body: {
        error: 'Monthly AI generation quota exceeded',
        quota: { used: userMonthCount, limit, tier, resetDate: startOfMonth.toISOString() },
      },
    }
  }

  return { allowed: true }
}

module.exports = { checkAiQuota, TIER_LIMITS, GLOBAL_DAILY_AI_CAP }
