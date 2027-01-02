// netlify/functions/stripe-webhook.cjs
// Handles Stripe webhook events for LaunchPilot payments and subscriptions

const Stripe = require('stripe')
const db = require('./utils/db.cjs')

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

// Sentinel for webhook events we cannot recover from (bad/missing metadata).
// Outer handler converts this to a 200 so Stripe stops retrying.
class UnrecoverableWebhookError extends Error {
  constructor(message) {
    super(message)
    this.name = 'UnrecoverableWebhookError'
  }
}

// The Stripe account is shared with other dizid apps, and Stripe sends every
// app's events to every endpoint. Only objects that stripe-checkout.cjs tagged
// are ours; others may carry a supabase_user_id too and must not be stored.
const isOurs = (stripeObject) => stripeObject.metadata?.app === 'launchpilot'

/**
 * Billing period of a subscription as ISO strings. Since Stripe API 2025-03-31
 * the dates sit on the subscription item; older versions have them on top.
 * A missing date is left out, so the stored value stays.
 */
function billingPeriod(subscription) {
  const item = subscription.items?.data?.[0]
  const start = item?.current_period_start ?? subscription.current_period_start
  const end = item?.current_period_end ?? subscription.current_period_end
  return {
    ...(start && { current_period_start: new Date(start * 1000).toISOString() }),
    ...(end && { current_period_end: new Date(end * 1000).toISOString() })
  }
}

/** Status to store; Stripe marks a planned cancellation with either field. */
function storedStatus(subscription) {
  const cancelPlanned = subscription.cancel_at_period_end || subscription.cancel_at
  return cancelPlanned ? 'cancelled' : subscription.status
}

/**
 * Upsert subscription record (one row per user for LaunchPilot).
 * Throws when the database is missing or fails, so the handler answers 500
 * and Stripe retries instead of losing a purchase.
 */
async function upsertSubscription(userId, data) {
  await db.upsertSubscription(userId, data)
  console.log('[stripe-webhook] Subscription saved for user:', userId)
}

/**
 * Handle checkout.session.completed
 * Fires for both one-time payments (Launcher) and subscription starts (Pro)
 */
async function handleCheckoutCompleted(session) {
  if (!isOurs(session)) return

  const userId = session.metadata?.supabase_user_id
  if (!userId) {
    throw new UnrecoverableWebhookError('Missing supabase_user_id in session metadata')
  }

  const tier = session.metadata?.tier
  const isSubscription = session.mode === 'subscription'

  // current_period_end is NOT NULL in the DB. For one-time purchases there is
  // no real expiry — we omit the field so the column default (now() + 1 month)
  // fires. Readers must distinguish "lifetime" via purchase_type='one_time',
  // never via current_period_end.
  const subscriptionData = {
    tier: tier || (isSubscription ? 'pro' : 'launcher'),
    stripe_customer_id: session.customer,
    stripe_subscription_id: isSubscription ? session.subscription : null,
    stripe_price_id: null,
    purchase_type: isSubscription ? 'subscription' : 'one_time',
    status: 'active',
    current_period_start: new Date().toISOString()
  }

  // Subscriptions: pull real period_end from Stripe.
  // One-time purchases: leave field unset → DB default applies.
  if (session.subscription && isSubscription) {
    try {
      const sub = await stripe.subscriptions.retrieve(session.subscription)
      subscriptionData.stripe_price_id = sub.items.data[0]?.price?.id || null
      Object.assign(subscriptionData, billingPeriod(sub))
    } catch (err) {
      console.warn('[stripe-webhook] Could not retrieve subscription details:', err.message)
    }
  }

  await upsertSubscription(userId, subscriptionData)

  // Record in payments table — idempotent on provider_payment_id so Stripe
  // webhook retries don't create duplicate rows. Errors bubble so Stripe retries.
  const providerPaymentId = session.payment_intent || session.subscription
  if (!providerPaymentId) {
    console.warn('[stripe-webhook] No payment_intent or subscription id on session — skipping payments row')
  } else if (await db.paymentExists(providerPaymentId)) {
    console.log('[stripe-webhook] Duplicate payment skipped:', providerPaymentId)
  } else {
    await db.insertPayment({
      userId,
      amount: session.amount_total / 100,
      status: 'completed',
      providerPaymentId,
      paymentType: isSubscription ? 'subscription' : 'one_time',
      metadata: { tier, session_id: session.id, app: 'launchpilot' }
    })
  }

  console.log('[stripe-webhook] Checkout completed:', { userId, tier, mode: session.mode })
}

/**
 * Handle customer.subscription.updated
 * Fires when subscription status changes (renewal, card update, etc.)
 */
async function handleSubscriptionUpdated(subscription) {
  if (!isOurs(subscription)) return

  const userId = subscription.metadata?.supabase_user_id
  if (!userId) {
    throw new UnrecoverableWebhookError(
      `No supabase_user_id in subscription ${subscription.id} metadata`
    )
  }

  await upsertSubscription(userId, {
    status: storedStatus(subscription),
    stripe_subscription_id: subscription.id,
    stripe_price_id: subscription.items.data[0]?.price?.id || null,
    ...billingPeriod(subscription),
    cancelled_at: subscription.canceled_at ? new Date(subscription.canceled_at * 1000).toISOString() : null
  })

  console.log('[stripe-webhook] Subscription updated:', subscription.id, 'status:', subscription.status)
}

/**
 * Handle customer.subscription.deleted
 * Fires when subscription is fully canceled (period ended)
 * Downgrade to launcher if they have a prior one-time purchase, else free
 */
async function handleSubscriptionDeleted(subscription) {
  if (!isOurs(subscription)) return

  const userId = subscription.metadata?.supabase_user_id
  if (!userId) {
    throw new UnrecoverableWebhookError(
      `No supabase_user_id in subscription ${subscription.id} metadata`
    )
  }

  // Check if user has a prior Launcher (one-time) purchase
  let downgradeToTier = 'free'
  if (await db.hasCompletedOneTimePayment(userId)) {
    downgradeToTier = 'launcher'
  }

  await upsertSubscription(userId, {
    tier: downgradeToTier,
    status: downgradeToTier === 'free' ? 'expired' : 'active',
    stripe_subscription_id: null,
    purchase_type: downgradeToTier === 'launcher' ? 'one_time' : 'subscription',
    cancelled_at: new Date().toISOString()
  })

  console.log('[stripe-webhook] Subscription deleted, downgraded to:', downgradeToTier)
}

/**
 * Handle invoice.payment_failed
 */
async function handlePaymentFailed(invoice) {
  // Newer Stripe API versions name the subscription under parent
  const subscriptionId = invoice.parent?.subscription_details?.subscription || invoice.subscription
  if (!subscriptionId) return

  const subscription = await stripe.subscriptions.retrieve(subscriptionId)
  if (!isOurs(subscription)) return

  const userId = subscription.metadata?.supabase_user_id
  if (!userId) {
    throw new UnrecoverableWebhookError(
      `No supabase_user_id in subscription ${subscriptionId} metadata`
    )
  }

  await upsertSubscription(userId, { status: 'past_due' })
  console.log('[stripe-webhook] Payment failed for subscription:', subscriptionId)
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' }
  }

  // Verify webhook signature
  const sig = event.headers['stripe-signature']
  if (!sig) {
    console.error('[stripe-webhook] Missing stripe-signature header')
    return { statusCode: 400, body: 'Missing signature' }
  }

  let stripeEvent
  try {
    stripeEvent = stripe.webhooks.constructEvent(
      event.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    )
  } catch (err) {
    console.error('[stripe-webhook] Signature verification failed:', err.message)
    return { statusCode: 400, body: `Webhook signature verification failed: ${err.message}` }
  }

  console.log('[stripe-webhook] Event received:', stripeEvent.type, stripeEvent.id)

  try {
    switch (stripeEvent.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(stripeEvent.data.object)
        break

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(stripeEvent.data.object)
        break

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(stripeEvent.data.object)
        break

      case 'invoice.payment_failed':
        await handlePaymentFailed(stripeEvent.data.object)
        break

      default:
        console.log('[stripe-webhook] Unhandled event type:', stripeEvent.type)
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ received: true })
    }
  } catch (error) {
    // Unrecoverable: event can never succeed on retry (missing metadata, etc.).
    // Ack with 200 so Stripe stops retrying, but log loudly.
    if (error instanceof UnrecoverableWebhookError) {
      console.error('[stripe-webhook] Unrecoverable, acknowledging:', error.message, 'event:', stripeEvent.id)
      return {
        statusCode: 200,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ received: true, skipped: error.message })
      }
    }

    // Transient (DB, network, Stripe API): return 500 so Stripe retries.
    // Stripe backs off for ~3 days — this is the safety net against
    // silent payment-without-upgrade.
    console.error('[stripe-webhook] Transient error, returning 500 for retry:', error.message, 'event:', stripeEvent.id)
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Internal webhook error' })
    }
  }
}
