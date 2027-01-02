import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAnalytics } from '@/composables/useAnalytics'
import { useSubscriptionStore } from '@/stores/subscriptionStore'
import { PAID_PLANS, toPaidPlan } from '@/utils/plans'

/**
 * Checkout from the pricing page: the plan picked before signup (/pricing?plan=...)
 * and the click that opens Stripe Checkout.
 */
export function usePlanCheckout() {
  const route = useRoute()
  const subscriptionStore = useSubscriptionStore()
  const { trackCtaClick } = useAnalytics()

  const checkoutError = ref('')

  // Not "selected" when the user already has this plan (or a higher one)
  const selectedPlan = computed(() => {
    const plan = toPaidPlan(route.query.plan)
    return plan && !subscriptionStore.canAccessTask(plan) ? plan : null
  })

  async function startCheckout(plan, location = `pricing-${plan}`) {
    checkoutError.value = ''
    trackCtaClick(location)
    try {
      await subscriptionStore.createCheckoutSession(PAID_PLANS[plan].priceId)
    } catch {
      // The store logs the cause
      checkoutError.value = 'Could not open the payment page. Please try again.'
    }
  }

  return { selectedPlan, checkoutError, startCheckout }
}
