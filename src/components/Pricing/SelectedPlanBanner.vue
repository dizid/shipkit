<template>
  <!-- Shown to signed-in users who picked a paid plan before signing up or logging in -->
  <div v-if="plan" class="selected-plan" role="region" aria-label="Your selected plan">
    <p class="selected-plan__text">
      You picked <strong>{{ plan.name }}</strong> ({{ plan.priceLabel }}).
    </p>
    <button
      class="selected-plan__cta btn-primary"
      :disabled="subscriptionStore.isLoading"
      @click="startCheckout(selectedPlan, 'pricing-continue')"
    >
      Continue to payment
    </button>
    <p v-if="checkoutError" class="selected-plan__error" role="alert">{{ checkoutError }}</p>
    <router-link to="/dashboard" class="selected-plan__skip">Not now, go to my dashboard</router-link>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { usePlanCheckout } from '@/composables/usePlanCheckout'
import { useAuthStore } from '@/stores/authStore'
import { useSubscriptionStore } from '@/stores/subscriptionStore'
import { PAID_PLANS } from '@/utils/plans'

const authStore = useAuthStore()
const subscriptionStore = useSubscriptionStore()
const { selectedPlan, checkoutError, startCheckout } = usePlanCheckout()

const plan = computed(() => (authStore.isAuthenticated ? PAID_PLANS[selectedPlan.value] : null))
</script>

<style scoped>
.selected-plan {
  max-width: 480px;
  margin: 0 auto 2.5rem;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  background: var(--cyberpunk-surface);
  border: 2px solid var(--cyberpunk-primary);
}

.selected-plan__text {
  margin: 0;
  color: var(--cyberpunk-text);
  font-size: 1.05rem;
}

.selected-plan__cta {
  width: 100%;
}

.selected-plan__cta:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.selected-plan__error {
  margin: 0;
  color: var(--cyberpunk-accent-light);
  font-size: 0.9rem;
}

.selected-plan__skip {
  color: var(--cyberpunk-text-secondary);
  font-size: 0.875rem;
}
</style>
