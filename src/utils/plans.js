/**
 * Paid plans and the "pending plan": the paid plan a logged-out visitor picked
 * on the pricing cards. It travels in the URL (/auth?signup=1&plan=launcher) and
 * is kept in sessionStorage as a fallback, so signing up or logging in ends on
 * /pricing?plan=... instead of losing the choice on the dashboard.
 */

const STORAGE_KEY = 'launchpilot_pending_plan'

/** Shown prices; the amount that is charged comes from the Stripe price. */
export const PAID_PLANS = {
  launcher: {
    name: 'Launcher',
    price: 29,
    priceLabel: '$29 one-time',
    priceId: import.meta.env.VITE_STRIPE_LAUNCHER_PRICE_ID
  },
  pro: {
    name: 'Pro',
    price: 9,
    priceLabel: '$9/month',
    priceId: import.meta.env.VITE_STRIPE_PRO_PRICE_ID
  }
}

/** Returns the plan key if it is a paid plan, else null (query values are untrusted). */
export function toPaidPlan(value) {
  return typeof value === 'string' && Object.hasOwn(PAID_PLANS, value) ? value : null
}

/** Plan key for a Stripe price id, or null. */
export function planForPriceId(priceId) {
  return Object.keys(PAID_PLANS).find((plan) => PAID_PLANS[plan].priceId === priceId) || null
}

/** Where a logged-out visitor goes after picking a paid plan. */
export function signupLinkFor(plan) {
  return { path: '/auth', query: { signup: '1', plan } }
}

// sessionStorage throws when the browser blocks site data: the URL then does the job alone
function withStorage(action) {
  try {
    return action(window.sessionStorage)
  } catch {
    return null
  }
}

/**
 * Call when a visitor opens /auth. Remembers ?plan=...; a "start free" link
 * (signup without a plan) forgets an earlier choice.
 */
export function rememberPlanFromQuery(query) {
  const plan = toPaidPlan(query.plan)
  if (plan) {
    withStorage((storage) => storage.setItem(STORAGE_KEY, plan))
  } else if (query.signup === '1' || query.mode === 'signup') {
    withStorage((storage) => storage.removeItem(STORAGE_KEY))
  }
}

/** The plan waiting for payment: from the URL, else from sessionStorage. */
export function getPendingPlan(query = {}) {
  return toPaidPlan(query.plan) || toPaidPlan(withStorage((storage) => storage.getItem(STORAGE_KEY)))
}

/** Destination after signup or login. Uses up the pending plan, so it redirects only once. */
export function takePostAuthRoute(query = {}) {
  const plan = getPendingPlan(query)
  withStorage((storage) => storage.removeItem(STORAGE_KEY))
  return plan ? { path: '/pricing', query: { plan } } : { path: '/dashboard' }
}
