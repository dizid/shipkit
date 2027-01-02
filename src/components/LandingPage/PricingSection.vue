<template>
  <section id="pricing" class="pricing section">
    <div class="section__inner">
      <div class="section__header">
        <span class="badge badge-highlight">Pricing</span>
        <h2 class="section__title">One free plan.<br>Two paid ones.</h2>
        <p class="section__subtitle">
          Start free and stay free as long as you like. Pay only when you want the next steps.
        </p>
      </div>

      <div class="pricing__grid">
        <!-- Free -->
        <div class="pricing__card pricing__card--free">
          <SpotArt name="sprout" class="pricing__art" />
          <div class="pricing__card-tier">Free</div>
          <div class="pricing__price">
            <span class="pricing__amount">$0</span>
            <span class="pricing__period">forever</span>
          </div>
          <p class="pricing__desc">
            Get your landing page, email list and launch posts ready before you spend a cent.
          </p>
          <ul class="pricing__features">
            <li v-for="f in freeFeatures" :key="f">
              <span class="pricing__check pricing__check--free">✓</span> {{ f }}
            </li>
          </ul>
          <router-link
            to="/auth?signup=1"
            class="pricing__cta btn-ghost"
            @click="trackCta('pricing-free')"
          >
            Start for free
          </router-link>
        </div>

        <!-- Launcher -->
        <div class="pricing__card pricing__card--launcher" :class="{ 'pricing__card--selected': selectedPlan === 'launcher' }">
          <div class="pricing__note-badge">Pay once</div>
          <SpotArt name="rocket" class="pricing__art" />
          <div class="pricing__card-tier">Launcher</div>
          <div class="pricing__price">
            <span class="pricing__amount">$29</span>
            <span class="pricing__period">one-time</span>
          </div>
          <p class="pricing__desc">
            For your launch week and the month after. One payment, no subscription.
          </p>
          <ul class="pricing__features">
            <li v-for="f in launcherFeatures" :key="f">
              <span class="pricing__check pricing__check--launcher">✓</span> {{ f }}
            </li>
          </ul>
          <span v-if="isCurrentTier('launcher')" class="pricing__current-badge">Current Plan</span>
          <button
            v-else-if="isAuthenticated"
            class="pricing__cta btn-highlight"
            :disabled="subscriptionStore.isLoading"
            @click="startCheckout('launcher')"
          >
            {{ selectedPlan === 'launcher' ? 'Continue to payment' : 'Get Launcher — $29' }}
          </button>
          <router-link
            v-else
            :to="signupLinkFor('launcher')"
            class="pricing__cta btn-highlight"
            @click="trackCta('pricing-launcher')"
          >
            Get Launcher — $29
          </router-link>
        </div>

        <!-- Pro -->
        <div class="pricing__card pricing__card--pro" :class="{ 'pricing__card--selected': selectedPlan === 'pro' }">
          <SpotArt name="tree" class="pricing__art" />
          <div class="pricing__card-tier">Pro</div>
          <div class="pricing__price">
            <span class="pricing__amount">$9</span>
            <span class="pricing__period">/month</span>
          </div>
          <p class="pricing__desc">
            For after your launch: everything in Launcher, with the Phase 4 tasks to keep growing.
          </p>
          <ul class="pricing__features">
            <li v-for="f in proFeatures" :key="f">
              <span class="pricing__check pricing__check--pro">✓</span> {{ f }}
            </li>
          </ul>
          <span v-if="isCurrentTier('pro')" class="pricing__current-badge">Current Plan</span>
          <button
            v-else-if="isAuthenticated"
            class="pricing__cta btn-accent"
            :disabled="subscriptionStore.isLoading"
            @click="startCheckout('pro')"
          >
            {{ selectedPlan === 'pro' ? 'Continue to payment' : 'Get Pro — $9/mo' }}
          </button>
          <router-link
            v-else
            :to="signupLinkFor('pro')"
            class="pricing__cta btn-accent"
            @click="trackCta('pricing-pro')"
          >
            Get Pro — $9/mo
          </router-link>
        </div>
      </div>

      <p v-if="checkoutError" class="pricing__error" role="alert">{{ checkoutError }}</p>

      <!-- How paying works: matches signupLinkFor, stripe-checkout.cjs and the refund promise in the FAQ -->
      <div class="pay-steps">
        <h3 class="pay-steps__title">How paying works</h3>
        <ol class="pay-steps__list">
          <li v-for="step in paySteps" :key="step.title">
            <strong>{{ step.title }}</strong>
            <span>{{ step.text }}</span>
          </li>
        </ol>
        <p class="pay-steps__note">
          Changed your mind, or want to stop Pro? Email
          <a href="mailto:marc@dizid.com">marc@dizid.com</a>.
          Every paid plan has a 30-day money-back guarantee, no questions asked.
        </p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useAnalytics } from '@/composables/useAnalytics'
import { useAuthStore } from '@/stores/authStore'
import { useSubscriptionStore } from '@/stores/subscriptionStore'
import { usePlanCheckout } from '@/composables/usePlanCheckout'
import { signupLinkFor } from '@/utils/plans'
import SpotArt from '@/components/LandingPage/art/SpotArt.vue'

const { trackCtaClick } = useAnalytics()
const authStore = useAuthStore()
const subscriptionStore = useSubscriptionStore()
const { selectedPlan, checkoutError, startCheckout } = usePlanCheckout()

const isAuthenticated = computed(() => authStore.isAuthenticated)

function isCurrentTier(tier) {
  return subscriptionStore.tier === tier
}

function trackCta(location) {
  trackCtaClick(location)
}

const freeFeatures = [
  'Phase 1: Pre-Launch (5 tasks)',
  'Basic AI advice (5 uses/month)',
  'Positioning template',
  'Landing page checklist'
]

const launcherFeatures = [
  'Everything in Free',
  'All 33 tasks across 4 phases',
  '400 AI generations a month',
  'Email sequence templates',
  'Directory submission pack',
  'Launch day playbook',
  'Cold email templates'
]

const proFeatures = [
  'Everything in Launcher',
  'Phase 4: Scaling (10 tasks)',
  'Lifetime updates'
]

const paySteps = [
  { title: 'Pick a plan', text: 'Choose Launcher or Pro and make your account.' },
  { title: 'Pay safely', text: 'You pay in US dollars on the secure checkout page of Stripe.' },
  { title: 'Start right away', text: 'After paying you come straight back to LaunchPilot.' }
]
</script>

<style scoped>
.section {
  padding: 6rem 1.5rem;
  background: var(--cyberpunk-dark-secondary);
}

.section__inner {
  max-width: 1100px;
  margin: 0 auto;
}

.section__header {
  text-align: center;
  margin-bottom: 3rem;
}

.section__header .badge {
  margin-bottom: 1rem;
  display: inline-block;
}

.section__title {
  font-family: var(--font-display);
  font-size: clamp(2rem, 5vw, 3rem);
  font-weight: 800;
  line-height: 1.15;
  margin-bottom: 1rem;
  color: var(--cyberpunk-text);
  letter-spacing: -1px;
}

.section__subtitle {
  color: var(--cyberpunk-text-secondary);
  font-size: 1.05rem;
  max-width: 560px;
  margin: 0 auto;
  line-height: 1.65;
}

.pricing__grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
  align-items: start;
}

/* Base card */
.pricing__card {
  background: var(--cyberpunk-surface);
  padding: 2rem 1.75rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  position: relative;
}

/* Per-tier border */
.pricing__card--free {
  border: 2px solid #f3b88e;
}

.pricing__card--launcher {
  border: 2px solid var(--warm-sun);
  transform: translateY(-8px);
  box-shadow: var(--warm-shadow);
}

.pricing__card--pro {
  border: 2px solid #f0b3c9;
}

/* Plan picked before signup (/pricing?plan=...) */
.pricing__card--selected {
  outline: 3px solid var(--cyberpunk-primary);
  outline-offset: 4px;
}

.pricing__error {
  text-align: center;
  margin-top: 2rem;
  color: var(--cyberpunk-accent-light);
}

.pricing__note-badge {
  position: absolute;
  top: -14px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--warm-sun);
  color: var(--cyberpunk-text);
  font-size: 0.8rem;
  font-weight: 700;
  padding: 0.25rem 0.75rem;
}

.pricing__art {
  width: 80px;
  height: 80px;
}

.pricing__card-tier {
  font-family: var(--font-display);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--cyberpunk-text-secondary);
}

.pricing__card--free .pricing__card-tier { color: var(--cyberpunk-primary); }
.pricing__card--launcher .pricing__card-tier { color: var(--cyberpunk-highlight); }
.pricing__card--pro .pricing__card-tier { color: var(--cyberpunk-accent-light); }

.pricing__price {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.pricing__amount {
  font-family: var(--font-display);
  font-size: 2.75rem;
  font-weight: 900;
  color: var(--cyberpunk-text);
  letter-spacing: -2px;
}

.pricing__period {
  font-size: 0.85rem;
  color: var(--cyberpunk-text-tertiary);
}

.pricing__desc {
  font-size: 0.9rem;
  color: var(--cyberpunk-text-secondary);
  line-height: 1.55;
}

.pricing__features {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  flex: 1;
}

.pricing__features li {
  font-size: 0.875rem;
  color: var(--cyberpunk-text-secondary);
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  line-height: 1.45;
}

.pricing__check {
  flex-shrink: 0;
  font-weight: 700;
}

.pricing__check--free { color: var(--cyberpunk-primary); }
.pricing__check--launcher { color: var(--cyberpunk-highlight); }
.pricing__check--pro { color: var(--cyberpunk-accent-light); }

.pricing__cta {
  display: block;
  text-align: center;
  text-decoration: none;
  padding: 0.875rem 1rem;
  font-weight: 700;
  font-size: 0.925rem;
  transition: all 0.3s;
  font-family: var(--font-body);
}

.pricing__cta.btn-highlight {
  background: var(--warm-sun);
  color: var(--cyberpunk-text);
}

.pricing__cta.btn-highlight:hover {
  background: #fcc944;
  box-shadow: 0 6px 18px rgba(138, 75, 8, 0.25);
}

.pricing__cta.btn-accent {
  background: var(--cyberpunk-accent);
  color: white;
}

.pricing__cta.btn-accent:hover {
  background: var(--cyberpunk-accent-light);
  box-shadow: 0 6px 18px rgba(176, 24, 90, 0.25);
}

.pricing__current-badge {
  display: block;
  text-align: center;
  padding: 0.875rem 1rem;
  font-weight: 700;
  font-size: 0.925rem;
  font-family: var(--font-body);
  color: var(--cyberpunk-text-secondary);
  border: 1px solid var(--cyberpunk-border);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.pricing__cta:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pay-steps {
  margin-top: 2.5rem;
  padding: 2rem 1.75rem;
  background: var(--cyberpunk-surface);
  border: 1px solid var(--cyberpunk-border);
}

.pay-steps__title {
  font-family: var(--font-display);
  font-size: 1.15rem;
  font-weight: 700;
  margin-bottom: 1.25rem;
}

.pay-steps__list {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: pay;
}

.pay-steps__list li {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding-left: 2.75rem;
  font-size: 0.925rem;
  line-height: 1.55;
  color: var(--cyberpunk-text-secondary);
  counter-increment: pay;
}

.pay-steps__list li::before {
  content: counter(pay);
  position: absolute;
  left: 0;
  top: 0;
  width: 2rem;
  height: 2rem;
  line-height: 2rem;
  text-align: center;
  font-weight: 700;
  color: var(--cyberpunk-text);
  background: var(--warm-sun);
  border-radius: 999px !important;
}

.pay-steps__list strong {
  color: var(--cyberpunk-text);
}

.pay-steps__note {
  margin: 1.5rem 0 0;
  font-size: 0.925rem;
  line-height: 1.6;
  color: var(--cyberpunk-text-secondary);
}

.pay-steps__note a {
  color: var(--cyberpunk-primary);
  text-decoration: underline;
}

@media (max-width: 900px) {
  .pricing__grid {
    grid-template-columns: 1fr;
    max-width: 480px;
    margin: 0 auto;
  }

  .pricing__card--launcher {
    transform: none;
  }

  .pricing__grid {
    gap: 2rem;
  }

  .pay-steps {
    max-width: 480px;
    margin-left: auto;
    margin-right: auto;
  }

  .pay-steps__list {
    grid-template-columns: 1fr;
  }
}
</style>
