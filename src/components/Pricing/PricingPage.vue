<template>
  <div class="pricing-page warm">
    <!-- Page hero -->
    <section class="pricing-page__hero">
      <SelectedPlanBanner />
      <div class="pricing-page__hero-inner">
        <h1 class="pricing-page__title">
          Simple pricing.<br>
          <span class="pricing-page__title-accent">Start for free.</span>
        </h1>
        <p class="pricing-page__sub">
          Start free and take your time. Want to go further? Pay $29 once or $9 a month,
          with 30 days to change your mind.
        </p>
      </div>
    </section>

    <!-- Reuse the shared pricing section component -->
    <PricingSection />

    <!-- FAQ teaser -->
    <section class="pricing-page__faq-teaser">
      <div class="pricing-page__faq-inner">
        <h2 class="pricing-page__faq-title">Any questions? Just ask.</h2>
        <p class="pricing-page__faq-desc">
          Read the <router-link to="/#faq" class="pricing-page__faq-link">FAQ on the home page</router-link>
          or send an email to
          <a href="mailto:marc@dizid.com" class="pricing-page__faq-link">marc@dizid.com</a>.
        </p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import '@/components/LandingPage/warm.css'
import PricingSection from '@/components/LandingPage/PricingSection.vue'
import SelectedPlanBanner from '@/components/Pricing/SelectedPlanBanner.vue'
import { useSubscriptionStore } from '@/stores/subscriptionStore'
import { useAnalytics } from '@/composables/useAnalytics'
import { useSeo } from '@/composables/useSeo'
import { onMounted } from 'vue'

// Phone browser bar in the page colour
useHead({ meta: [{ name: 'theme-color', content: '#fff8ee' }] })

useSeo({
  title: 'Pricing',
  description: "Start free. Upgrade when you're ready to go all-in on your launch. 30-day money-back guarantee on all paid plans.",
  path: '/pricing/'
})

const { trackPricingView } = useAnalytics()

onMounted(() => {
  // GA4: page_view with page_title: 'Pricing'
  trackPricingView()
  // Know the current plan, so nobody is asked to pay for a plan they already have
  useSubscriptionStore().fetchSubscription()
})
</script>

<style scoped>
.pricing-page {
  min-height: 100vh;
  background: var(--cyberpunk-dark);
}

.pricing-page__hero {
  padding: 7rem 1.5rem 2rem;
  text-align: center;
}

.pricing-page__hero-inner {
  max-width: 640px;
  margin: 0 auto;
}

.pricing-page__title {
  font-family: var(--font-display);
  font-size: clamp(2.25rem, 6vw, 3.5rem);
  font-weight: 800;
  line-height: 1.1;
  margin-bottom: 1.25rem;
  color: var(--cyberpunk-text);
  letter-spacing: -2px;
}

.pricing-page__title-accent {
  color: var(--cyberpunk-primary);
}

.pricing-page__sub {
  color: var(--cyberpunk-text-secondary);
  font-size: 1.05rem;
  line-height: 1.65;
}

/* FAQ teaser */
.pricing-page__faq-teaser {
  padding: 4rem 1.5rem;
  text-align: center;
  background: var(--cyberpunk-dark);
}

.pricing-page__faq-inner {
  max-width: 560px;
  margin: 0 auto;
}

.pricing-page__faq-title {
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--cyberpunk-text);
  margin-bottom: 0.75rem;
}

.pricing-page__faq-desc {
  color: var(--cyberpunk-text-secondary);
  font-size: 0.95rem;
  line-height: 1.6;
}

.pricing-page__faq-link {
  color: var(--cyberpunk-primary);
  text-decoration: underline;
  transition: color 0.2s;
}

.pricing-page__faq-link:hover {
  color: var(--cyberpunk-primary-light);
  text-decoration: underline;
}
</style>
