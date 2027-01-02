// netlify/functions/page-check.cjs
// "What is still missing on your landing page?" (T-1304). Signed-in users only.
// The paid check happens here: a free account only ever receives the first two
// findings. No AI, so no cost per check.

const db = require('./utils/db.cjs')
const { verifyAuth, getCorsOrigin } = require('./utils/auth.cjs')
const { fetchPublicPage, parsePublicUrl, PageFetchError } = require('./utils/safeFetch.cjs')
const { checkPage } = require('./utils/pageChecks.cjs')

const FREE_FINDINGS = 2
const DAILY_LIMIT = 20
const PAID_TIERS = ['launcher', 'pro']

function reply(event, statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': getCorsOrigin(event),
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    },
    body: JSON.stringify(body)
  }
}

/** Cut the result down to what this tier may see. */
function forTier({ missing, passed }, tier) {
  const paid = PAID_TIERS.includes(tier)
  return {
    paid,
    findings: paid ? missing : missing.slice(0, FREE_FINDINGS),
    hiddenCount: paid ? 0 : Math.max(0, missing.length - FREE_FINDINGS),
    // Which checks passed would reveal the hidden ones, so free gets no list
    passed: paid ? passed : []
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return reply(event, 200, {})
  if (event.httpMethod !== 'POST') return reply(event, 405, { error: 'Method Not Allowed' })

  let userId
  try {
    ({ userId } = await verifyAuth(event))
  } catch {
    return reply(event, 401, { error: 'Please sign in again.' })
  }

  try {
    let input
    try {
      input = JSON.parse(event.body || '{}')?.url
    } catch {
      return reply(event, 400, { error: 'Invalid request.' })
    }
    // A mistyped or refused address costs none of the daily checks
    parsePublicUrl(input)

    // Count first, then look: parallel requests see each other's rows.
    // Rows live in ai_usage under their own app name, so they never touch the
    // AI quota (which counts app = 'launchpilot' only).
    const now = new Date()
    const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const checkId = await db.insertPageCheck(userId)
    if (await db.countPageChecks(userId, startOfDay) > DAILY_LIMIT) {
      await db.removeAiUsage(checkId)
      return reply(event, 429, { error: `You've used all ${DAILY_LIMIT} page checks for today. Try again tomorrow.` })
    }

    const page = await fetchPublicPage(input)
    // A failed lookup shows the free view rather than giving paid results away
    const subscription = await db.getSubscription(userId).catch((err) => {
      console.error('[page-check] Subscription lookup failed:', err.message)
      return null
    })

    return reply(event, 200, {
      url: page.url,
      truncated: page.truncated,
      ...forTier(checkPage(page.html), subscription?.tier)
    })
  } catch (err) {
    if (err instanceof PageFetchError) return reply(event, 400, { error: err.message })
    console.error('[page-check] Failed:', err.message)
    return reply(event, 503, { error: 'The page check is unavailable right now. Please try again later.' })
  }
}
