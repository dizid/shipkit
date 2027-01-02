<template>
  <section class="final-cta">
    <div class="final-cta__content">
      <SpotArt name="rocket" class="final-cta__art" />
      <h2 class="final-cta__headline">
        You built something good.<br>
        <span class="final-cta__headline-accent">Let's help people find it.</span>
      </h2>
      <p class="final-cta__sub">
        Phase 1 is free and you don't need a card.
        Start with one task and see how it feels.
      </p>
      <router-link
        to="/auth?signup=1"
        class="btn-primary final-cta__btn"
        @click="trackCtaClick('final-cta')"
      >
        Start for free
      </router-link>
      <div class="final-cta__reassurance">
        <span>5 tasks, free forever</span>
        <span class="final-cta__dot" aria-hidden="true">&middot;</span>
        <span>No card needed</span>
        <span class="final-cta__dot" aria-hidden="true">&middot;</span>
        <span>30-day refund on paid plans</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import SpotArt from '@/components/LandingPage/art/SpotArt.vue'
import { useAnalytics } from '@/composables/useAnalytics'

const { trackCtaClick } = useAnalytics()
</script>

<style scoped>
.final-cta {
  position: relative;
  padding: 5rem 1.5rem;
  text-align: center;
  overflow: hidden;
  background: var(--cyberpunk-dark);
  border-top: 1px solid var(--cyberpunk-border);
}

.final-cta__art {
  width: 112px;
  height: 112px;
  margin: 0 auto 1.5rem;
}

.final-cta__content {
  position: relative;
  z-index: 1;
  max-width: 680px;
  margin: 0 auto;
}

.final-cta__headline {
  font-family: var(--font-display);
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  font-weight: 800;
  line-height: 1.15;
  color: var(--cyberpunk-text);
  margin-bottom: 1.25rem;
  letter-spacing: -1.5px;
}

.final-cta__headline-accent {
  color: var(--cyberpunk-primary);
}

.final-cta__sub {
  color: var(--cyberpunk-text-secondary);
  font-size: 1.05rem;
  line-height: 1.65;
  margin-bottom: 2.5rem;
}

.final-cta__btn {
  display: inline-block;
  text-decoration: none;
  padding: 1rem 2.25rem;
  font-size: 1.05rem;
  font-weight: 700;
  font-family: var(--font-body);
  margin-bottom: 1.5rem;
  transition: all 0.3s;
}

.final-cta__btn:hover {
  box-shadow: 0 6px 18px rgba(185, 60, 10, 0.25);
}

.final-cta__reassurance {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  font-size: 0.9rem;
  color: var(--cyberpunk-text-tertiary);
}

.final-cta__dot {
  opacity: 0.4;
}
</style>
