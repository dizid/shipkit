<template>
  <section id="solution" class="solution section">
    <div class="section__inner">
      <div class="section__header">
        <span class="badge badge-primary">The plan</span>
        <h2 class="section__title">4 phases. 33 tasks.<br>One thing at a time.</h2>
        <p class="section__subtitle">
          Every task has clear steps and a template. AI writes the first draft, and you make it sound like you.
        </p>
      </div>

      <div class="solution__grid">
        <div
          v-for="phase in phases"
          :key="phase.number"
          class="card solution__card"
          :class="`solution__card--${phase.tier}`"
        >
          <div class="solution__card-header">
            <SpotArt :name="phase.art" class="solution__art" />
            <span class="badge" :class="tierBadgeClass(phase.tier)">{{ tierLabel(phase.tier) }}</span>
          </div>
          <h3 class="solution__card-title">{{ phase.label }}</h3>
          <p class="solution__task-count">Phase {{ phase.number }} · {{ phase.taskCount }} tasks</p>
          <ul class="solution__bullets">
            <li v-for="bullet in phase.bullets" :key="bullet">{{ bullet }}</li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { phases as rawPhases } from '@/tasks/index.js'
import SpotArt from '@/components/LandingPage/art/SpotArt.vue'

// Augment with bullet descriptions per phase
const phaseBullets = {
  1: [
    'A landing page that explains your app',
    'A place to collect email addresses',
    'Launch posts, analytics and feedback ready to go'
  ],
  2: [
    'A calm plan for launch day',
    'Messages for communities and newsletters',
    'Pricing, onboarding and launch week emails'
  ],
  3: [
    'Get found with SEO, content and AI visibility',
    'Talk to your users and learn what they need',
    'Ask for testimonials, referrals and partnerships'
  ],
  4: [
    'Try ads, affiliates and friendly outreach',
    'Improve your pricing and automate your emails',
    'Build a community and routines that last'
  ]
}

const phaseArt = { 1: 'sprout', 2: 'rocket', 3: 'people', 4: 'tree' }

const phases = rawPhases.map(p => ({ ...p, bullets: phaseBullets[p.number], art: phaseArt[p.number] }))

function tierBadgeClass(tier) {
  return {
    free: 'badge-primary',
    launcher: 'badge-highlight',
    pro: 'badge-accent'
  }[tier]
}

function tierLabel(tier) {
  return {
    free: 'Free',
    launcher: 'Launcher',
    pro: 'Pro'
  }[tier]
}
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

.solution__grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1.25rem;
}

.solution__card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  position: relative;
}

/* Top border colour per tier */
.solution__card--free {
  border-top: 5px solid #f3b88e;
}

.solution__card--launcher {
  border-top: 5px solid #f2cf72;
}

.solution__card--pro {
  border-top: 5px solid #f0b3c9;
}

.solution__card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.solution__art {
  width: 72px;
  height: 72px;
}

.solution__card-title {
  font-family: var(--font-display);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--cyberpunk-text);
  line-height: 1.3;
}

.solution__task-count {
  font-family: var(--font-mono);
  font-size: 0.85rem;
  color: var(--cyberpunk-text-tertiary);
}

.solution__bullets {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1;
}

.solution__bullets li {
  font-size: 0.85rem;
  color: var(--cyberpunk-text-secondary);
  line-height: 1.5;
  padding-left: 1rem;
  position: relative;
}

.solution__bullets li::before {
  content: '›';
  position: absolute;
  left: 0;
  color: var(--cyberpunk-primary);
  font-weight: 700;
}

@media (max-width: 1024px) {
  .solution__grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 600px) {
  .solution__grid {
    grid-template-columns: 1fr;
  }
}
</style>
