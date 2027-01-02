<template>
  <!-- Funnel: [Ad / organic] -> [/ hero] -> [email_capture] -> [/auth sign_up] -->
  <section class="hero">
    <div class="hero__inner">
    <div class="hero__content">
      <!-- Eyebrow label -->
      <div class="hero__eyebrow">
        <span class="badge badge-primary">A friendly launch guide for indie developers</span>
      </div>

      <!-- Headline -->
      <h1 class="hero__headline">
        Go from
        <span class="hero__headline-gradient">shipped</span>
        to
        <span class="hero__headline-gradient-alt">paid</span>,
        one small step at a time.
      </h1>

      <!-- Subheadline -->
      <p class="hero__sub">
        You built something good. LaunchPilot helps people find it, with 33 clear
        tasks, templates you can copy, and AI that writes the first draft.
      </p>

      <!-- CTA buttons -->
      <div class="hero__actions">
        <router-link
          to="/auth?signup=1"
          class="btn-primary hero__btn-primary"
          @click="trackCtaClick('hero')"
        >
          Start your free checklist
        </router-link>
        <a
          href="#pricing"
          class="btn-ghost hero__btn-secondary"
          @click.prevent="scrollToPricing"
        >
          See the prices
        </a>
      </div>

      <!-- Social proof -->
      <p class="hero__social-proof">
        First 5 tasks free, no card needed. After that $29 once or $9 a month.
      </p>

      <!-- Plain "what is this" answer for people and AI engines (GEO).
           Keep in sync with the static copy in index.html and public/llms.txt. -->
      <p class="hero__about">
        LaunchPilot is a guided launch checklist for indie developers who have
        built an app and now need users and paying customers. It splits the
        launch into 33 tasks across 4 phases (pre-launch, launch, growth and
        scaling), with templates and AI help to draft the marketing copy.
        Phase 1 is free.
      </p>

      <!-- Email capture -->
      <div class="hero__capture">
        <p class="hero__capture-label">Just looking around? Get launch tips by email:</p>
        <form
          v-if="!submitted"
          class="hero__capture-form"
          @submit.prevent="captureEmail"
        >
          <input
            v-model="email"
            type="email"
            placeholder="your@email.com"
            class="hero__capture-input"
            :disabled="loading"
            required
          />
          <button
            type="submit"
            class="btn-primary hero__capture-btn"
            :disabled="loading"
          >
            {{ loading ? 'Saving...' : 'Send me tips' }}
          </button>
        </form>
        <p v-if="submitted" class="hero__capture-success">
          You're on the list. Talk soon!
        </p>
        <p v-if="captureError" class="hero__capture-error">{{ captureError }}</p>
      </div>
    </div>
    <HeroArt class="hero__art" />
    </div>
  </section>
</template>

<script setup>
import { useEmailCapture } from '@/composables/useEmailCapture'
import HeroArt from '@/components/LandingPage/art/HeroArt.vue'
import { useAnalytics } from '@/composables/useAnalytics'

const { trackCtaClick } = useAnalytics()
const { email, submitted, loading, error: captureError, captureEmail } = useEmailCapture('hero')

function scrollToPricing() {
  const el = document.getElementById('pricing')
  if (el) el.scrollIntoView({ behavior: 'smooth' })
}
</script>

<style scoped>
.hero {
  position: relative;
  padding: 7rem 1.5rem 4rem;
  overflow: hidden;
}

/* Text left, drawing right; the drawing goes below the text on small screens */
.hero__inner {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 3rem;
  align-items: center;
  max-width: 1140px;
  margin: 0 auto;
}

.hero__art {
  width: 100%;
  max-width: 440px;
  height: auto;
  margin: 0 auto;
}

@media (max-width: 900px) {
  .hero__inner {
    grid-template-columns: minmax(0, 1fr);
    gap: 2rem;
  }

  .hero__art {
    max-width: 260px;
  }
}

/* Phones: a small drawing above the headline, with the start button still in view */
@media (min-width: 360px) and (max-width: 600px) {
  .hero__inner {
    gap: 0.75rem;
  }

  .hero__art {
    order: -1;
    max-width: 150px;
    margin: 0;
  }
}

.hero__content {
  min-width: 0;
}

.hero__eyebrow {
  margin-bottom: 1.5rem;
}

.hero__headline {
  font-family: var(--font-display);
  font-size: clamp(2rem, 4.6vw, 3.35rem);
  font-weight: 800;
  line-height: 1.15;
  margin-bottom: 1.5rem;
  color: var(--cyberpunk-text);
  letter-spacing: -1px;
}

.hero__headline-gradient {
  color: var(--cyberpunk-primary);
}

.hero__headline-gradient-alt {
  color: var(--cyberpunk-accent);
}

.hero__sub {
  font-size: clamp(1rem, 2.5vw, 1.2rem);
  color: var(--cyberpunk-text-secondary);
  line-height: 1.7;
  margin-bottom: 1.75rem;
  max-width: 560px;
}

.hero__actions {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1.25rem;
}

.hero__btn-primary {
  font-size: 1rem;
  padding: 0.875rem 2rem;
  text-decoration: none;
  display: inline-block;
  font-family: var(--font-body);
  font-weight: 700;
  letter-spacing: 0.3px;
}

.hero__btn-secondary {
  font-size: 1rem;
  padding: 0.875rem 1.5rem;
  text-decoration: none;
  display: inline-block;
  font-family: var(--font-body);
  font-weight: 600;
}

.hero__social-proof {
  color: var(--cyberpunk-text-secondary);
  font-size: 0.95rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
}

/* Plain "what is this" paragraph */
.hero__about {
  max-width: 560px;
  margin: 0 0 1.75rem;
  font-size: 0.9rem;
  line-height: 1.6;
  color: var(--cyberpunk-text-tertiary);
}

/* Email capture */
.hero__capture {
  margin-top: 1rem;
}

.hero__capture-label {
  font-size: 0.9rem;
  color: var(--cyberpunk-text-secondary);
  margin-bottom: 0.625rem;
  font-family: var(--font-mono);
}

.hero__capture-form {
  display: flex;
  max-width: 440px;
}

.hero__capture-input {
  flex: 1;
  font-size: 0.9rem;
  padding: 0.75rem 1rem;
}

.hero__capture-btn {
  flex-shrink: 0;
  padding: 0.75rem 1.25rem;
  font-size: 0.875rem;
  white-space: nowrap;
}

.hero__capture-success {
  color: var(--warm-success);
  font-size: 0.9rem;
  font-family: var(--font-mono);
}

.hero__capture-error {
  color: var(--cyberpunk-accent-light);
  font-size: 0.875rem;
  margin-top: 0.5rem;
}

/* Phones: reserve the web-font line count, so the narrower fallback font does
   not push the buttons down when the fonts arrive (layout shift). */
@media (max-width: 480px) {
  .hero__headline { min-height: 3lh; }
  .hero__sub { min-height: 4lh; }
}

@media (max-width: 480px) {
  .hero {
    padding: 5rem 1rem 3rem;
  }

  .hero__capture-form {
    flex-direction: column;
  }
}
</style>
