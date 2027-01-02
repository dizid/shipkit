// netlify/functions/stripe-checkout.cjs
// Creates a Stripe Checkout Session for Launcher ($29 one-time) or Pro ($9/mo subscription)

const Stripe = require('stripe')
const db = require('./utils/db.cjs')
const { verifyAuth, getCorsOrigin } = require('./utils/auth.cjs')

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)


// verifyAuth errors that mean "not signed in" (401), not a server fault (500)
const AUTH_ERRORS = new Set([
  'Authentication failed',
  'Missing authorization header',
  'Invalid authorization header format'
])

// Map price IDs to checkout modes
const PRICE_CONFIG = {
  [process.env.VITE_STRIPE_LAUNCHER_PRICE_ID]: { mode: 'payment', tier: 'launcher' },
  [process.env.VITE_STRIPE_PRO_PRICE_ID]: { mode: 'subscription', tier: 'pro' }
}

exports.handler = async (event) => {
  // CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': getCorsOrigin(event),
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      },
      body: ''
    }
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
      body: JSON.stringify({ error: 'Method Not Allowed' })
    }
  }

  try {
    // Verify authentication
    const { userId, user } = await verifyAuth(event)

    // Parse request
    const { priceId } = JSON.parse(event.body || '{}')
    if (!priceId) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Missing priceId' })
      }
    }

    const config = PRICE_CONFIG[priceId]
    if (!config) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Invalid priceId' })
      }
    }

    // Find or create Stripe customer
    let stripeCustomerId = null

    if (db.isConfigured()) {
      // A failed lookup must not block a purchase: fall back to a new customer
      try {
        const subData = await db.getSubscription(userId)
        stripeCustomerId = subData?.stripe_customer_id
      } catch (err) {
        console.warn('[stripe-checkout] Customer lookup failed, creating a new customer:', err.message)
      }
    }

    if (!stripeCustomerId) {
      // Create new Stripe customer
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          supabase_user_id: userId,
          app: 'launchpilot'
        }
      })
      stripeCustomerId = customer.id
    }

    // Determine success/cancel URLs
    const origin = getCorsOrigin(event) // only our own hosts, never any Origin header
    // plan + session_id feed the GA4 purchase event (Stripe fills in the session id)
    const successUrl = `${origin}/dashboard?checkout=success&plan=${config.tier}&session_id={CHECKOUT_SESSION_ID}`
    const cancelUrl = `${origin}/pricing?plan=${config.tier}`

    // Build checkout session params
    const sessionParams = {
      customer: stripeCustomerId,
      mode: config.mode,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        supabase_user_id: userId,
        app: 'launchpilot',
        tier: config.tier
      }
    }

    // For subscriptions, add subscription metadata
    if (config.mode === 'subscription') {
      sessionParams.subscription_data = {
        metadata: {
          supabase_user_id: userId,
          app: 'launchpilot',
          tier: config.tier
        }
      }
    }

    // For one-time payments, add payment intent metadata
    if (config.mode === 'payment') {
      sessionParams.payment_intent_data = {
        metadata: {
          supabase_user_id: userId,
          app: 'launchpilot',
          tier: config.tier
        }
      }
    }

    const session = await stripe.checkout.sessions.create(sessionParams)

    console.log('[stripe-checkout] Session created:', session.id, 'for tier:', config.tier)

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': getCorsOrigin(event),
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      },
      body: JSON.stringify({ url: session.url })
    }
  } catch (error) {
    console.error('[stripe-checkout] Error:', error.message)

    if (AUTH_ERRORS.has(error.message)) {
      return {
        statusCode: 401,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Unauthorized' })
      }
    }

    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
      body: JSON.stringify({ error: 'Failed to create checkout session' })
    }
  }
}
