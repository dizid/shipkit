/**
 * Server-side database access for Netlify Functions (Neon Postgres, T-0951).
 *
 * Functions connect with DATABASE_URL as the table owner, so row level
 * security does not apply here: every query below must filter by the verified
 * user id itself. The browser never uses this module (it goes through the
 * Neon Data API with the user's own token and RLS).
 *
 * All queries are parameterized ($1, $2, ...). Table and column names are
 * never taken from input (see SUBSCRIPTION_COLUMNS).
 */

const { neon } = require('@neondatabase/serverless')

const APP = 'launchpilot'

let sqlClient = null

/**
 * Lazily create the Neon HTTP query function.
 * @returns {Function|null} null when DATABASE_URL is not set (callers fail closed)
 */
function getSql() {
  if (sqlClient) return sqlClient
  if (!process.env.DATABASE_URL) return null
  sqlClient = neon(process.env.DATABASE_URL)
  return sqlClient
}

/** Throws when the database is not configured. */
function requireSql() {
  const sql = getSql()
  if (!sql) throw new Error('Database not configured (DATABASE_URL missing)')
  return sql
}

/** True when DATABASE_URL is set. */
function isConfigured() {
  return Boolean(process.env.DATABASE_URL)
}

// ---- AI usage ----------------------------------------------------------------

/**
 * Count answered AI calls since a moment, for one user or for everyone.
 * @param {{ userId?: string, since: Date }} options
 * @returns {Promise<number>}
 */
async function countAiUsage({ userId, since }) {
  const sql = requireSql()
  const rows = userId
    ? await sql.query(
      'select count(*)::int as n from ai_usage where app = $1 and user_id = $2 and created_at >= $3',
      [APP, userId, since.toISOString()]
    )
    : await sql.query(
      'select count(*)::int as n from ai_usage where app = $1 and created_at >= $2',
      [APP, since.toISOString()]
    )
  return rows[0].n
}

/**
 * Count one AI call before it is made (token numbers follow in setAiUsageTokens).
 * @returns {Promise<string>} the row id
 */
async function insertAiUsage({ userId, taskId, model }) {
  const sql = requireSql()
  const rows = await sql.query(
    `insert into ai_usage (user_id, app, task_id, model)
     values ($1, $2, $3, $4)
     returning id`,
    [userId, APP, taskId ?? null, model ?? null]
  )
  return rows[0].id
}

/** Store the token numbers of an answered AI call. */
async function setAiUsageTokens(id, { tokensInput, tokensOutput }) {
  const sql = requireSql()
  await sql.query(
    'update ai_usage set tokens_input = $2, tokens_output = $3 where id = $1 and app = $4',
    [id, tokensInput ?? 0, tokensOutput ?? 0, APP]
  )
}

/** Take back a counted AI call that was refused or never answered. */
async function removeAiUsage(id) {
  const sql = requireSql()
  await sql.query('delete from ai_usage where id = $1 and app in ($2, $3)', [id, APP, `${APP}-pagecheck`])
}

// ---- Page checks (T-1304) -------------------------------------------------------
// Counted in ai_usage under their own app name: no new table, and the AI quota
// (app = 'launchpilot') never sees them.

const PAGE_CHECK_APP = `${APP}-pagecheck`

/** Count one page check. @returns {Promise<string>} the row id (removeAiUsage takes it back) */
async function insertPageCheck(userId) {
  const sql = requireSql()
  const rows = await sql.query(
    "insert into ai_usage (user_id, app, task_id) values ($1, $2, 'page-check') returning id",
    [userId, PAGE_CHECK_APP]
  )
  return rows[0].id
}

/** This user's page checks since a moment. */
async function countPageChecks(userId, since) {
  const sql = requireSql()
  const rows = await sql.query(
    'select count(*)::int as n from ai_usage where app = $1 and user_id = $2 and created_at >= $3',
    [PAGE_CHECK_APP, userId, since.toISOString()]
  )
  return rows[0].n
}

// ---- Subscriptions -------------------------------------------------------------

/**
 * This user's LaunchPilot subscription row, or null (= free tier).
 * @returns {Promise<object|null>}
 */
async function getSubscription(userId) {
  const sql = requireSql()
  const rows = await sql.query(
    'select * from subscriptions where user_id = $1 and app = $2 limit 1',
    [userId, APP]
  )
  return rows[0] ?? null
}

// Columns the Stripe webhook may set; anything else is ignored.
const SUBSCRIPTION_COLUMNS = [
  'tier', 'status', 'purchase_type', 'stripe_customer_id', 'stripe_subscription_id',
  'stripe_price_id', 'current_period_start', 'current_period_end', 'cancelled_at'
]

/**
 * Create or update this user's subscription row (one per user per app).
 * Only the given columns change; omitted ones keep their value, or their
 * column default on insert (current_period_end for one-time purchases).
 */
async function upsertSubscription(userId, data) {
  const sql = requireSql()
  const columns = SUBSCRIPTION_COLUMNS.filter((col) => Object.prototype.hasOwnProperty.call(data, col))
  const values = columns.map((col) => data[col])
  const insertCols = ['user_id', 'app', ...columns]
  const placeholders = insertCols.map((_, i) => `$${i + 1}`)
  const updates = [...columns.map((col) => `${col} = excluded.${col}`), 'updated_at = now()']
  await sql.query(
    `insert into subscriptions (${insertCols.join(', ')})
     values (${placeholders.join(', ')})
     on conflict (user_id, app) do update set ${updates.join(', ')}`,
    [userId, APP, ...values]
  )
}

// ---- Payments -----------------------------------------------------------------

/** True when a payment with this Stripe id is already stored (webhook retries). */
async function paymentExists(providerPaymentId) {
  const sql = requireSql()
  const rows = await sql.query('select 1 from payments where provider_payment_id = $1 limit 1', [providerPaymentId])
  return rows.length > 0
}

/** Store one payment; a duplicate provider_payment_id is skipped, not an error. */
async function insertPayment({ userId, amount, status, providerPaymentId, paymentType, metadata }) {
  const sql = requireSql()
  await sql.query(
    `insert into payments (user_id, amount, status, provider, provider_payment_id, payment_type, metadata)
     values ($1, $2, $3, 'stripe', $4, $5, $6)
     on conflict (provider_payment_id) do nothing`,
    [userId, amount, status, providerPaymentId, paymentType, JSON.stringify(metadata ?? {})]
  )
}

/** True when the user ever completed a one-time (Launcher) purchase. */
async function hasCompletedOneTimePayment(userId) {
  const sql = requireSql()
  const rows = await sql.query(
    "select 1 from payments where user_id = $1 and payment_type = 'one_time' and status = 'completed' limit 1",
    [userId]
  )
  return rows.length > 0
}

// ---- Waitlist -----------------------------------------------------------------

/**
 * Add an e-mail to the waitlist.
 * @returns {Promise<{ duplicate: boolean }>}
 */
async function insertWaitlist({ email, source, utmSource, utmMedium, utmCampaign }) {
  const sql = requireSql()
  const rows = await sql.query(
    `insert into waitlist (email, source, utm_source, utm_medium, utm_campaign)
     values ($1, $2, $3, $4, $5)
     on conflict (email) do nothing
     returning id`,
    [email, source || 'unknown', utmSource || null, utmMedium || null, utmCampaign || null]
  )
  return { duplicate: rows.length === 0 }
}

module.exports = {
  APP,
  isConfigured,
  countAiUsage,
  insertAiUsage,
  setAiUsageTokens,
  removeAiUsage,
  insertPageCheck,
  countPageChecks,
  getSubscription,
  upsertSubscription,
  SUBSCRIPTION_COLUMNS,
  paymentExists,
  insertPayment,
  hasCompletedOneTimePayment,
  insertWaitlist
}
