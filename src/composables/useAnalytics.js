/**
 * GA4 event tracking composable.
 * Wraps window.gtag calls so components stay clean.
 * No-ops if gtag is not loaded (dev environment / ad blockers).
 *
 * Events tracked:
 * - sign_up         → method: 'email', plan: (free, launcher, pro)
 * - page_view       → page_title: 'Pricing'
 * - cta_click       → location: (hero, navbar, final-cta, pricing-free, pricing-launcher, pricing-pro, pricing-continue)
 * - begin_checkout  → plan, value, currency, items (when stripe-checkout is called)
 * - purchase        → same + transaction_id = Stripe Checkout Session id (on the success return)
 * - tool_use       → tool: (launch_post_generator)
 * - email_capture   → source: (hero)
 */
import { PAID_PLANS } from '@/utils/plans'

// GA4 ecommerce fields for a paid plan
function planParams(plan) {
  const { name, price } = PAID_PLANS[plan]
  return {
    plan,
    currency: 'USD',
    value: price,
    items: [{ item_id: plan, item_name: `LaunchPilot ${name}`, price, quantity: 1 }]
  }
}

export function useAnalytics() {
  function trackEvent(name, params = {}) {
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', name, params)
    }
  }

  return {
    trackSignup: (plan) => trackEvent('sign_up', { method: 'email', plan: plan || 'free' }),
    trackBeginCheckout: (plan) => trackEvent('begin_checkout', planParams(plan)),
    trackPurchase: (plan, transactionId) => trackEvent('purchase', { transaction_id: transactionId, ...planParams(plan) }),
    trackPricingView: () => trackEvent('page_view', { page_title: 'Pricing' }),
    trackToolUse: (tool) => trackEvent('tool_use', { tool }),
    trackCtaClick: (location) => trackEvent('cta_click', { location }),
    trackEmailCapture: (source) => trackEvent('email_capture', { source })
  }
}
