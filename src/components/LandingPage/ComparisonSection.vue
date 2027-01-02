<template>
  <section id="comparison" class="comparison section">
    <div class="section__inner">
      <div class="section__header">
        <span class="badge badge-primary">Why LaunchPilot</span>
        <h2 class="section__title">Other good ways to launch,<br>and where we fit in.</h2>
      </div>

      <div class="comparison__grid">
        <div v-for="item in comparisons" :key="item.vs" class="card comparison__card">
          <div class="comparison__vs-header">
            <span class="comparison__vs-label">LaunchPilot vs</span>
            <h3 class="comparison__vs-name">{{ item.vs }}</h3>
          </div>

          <div class="comparison__cols">
            <!-- LaunchPilot column -->
            <div class="comparison__col comparison__col--ours">
              <div class="comparison__col-header">
                <span class="comparison__col-badge comparison__col-badge--ours">LaunchPilot</span>
              </div>
              <ul class="comparison__list">
                <li v-for="point in item.ours" :key="point">
                  <span class="comparison__icon comparison__icon--win">✓</span>
                  {{ point }}
                </li>
              </ul>
            </div>

            <!-- Divider -->
            <div class="comparison__divider" aria-hidden="true"></div>

            <!-- Other column -->
            <div class="comparison__col comparison__col--other">
              <div class="comparison__col-header">
                <span class="comparison__col-badge comparison__col-badge--other">{{ item.vs }}</span>
              </div>
              <ul class="comparison__list">
                <li v-for="point in item.other" :key="point">
                  <span class="comparison__icon comparison__icon--other" aria-hidden="true">•</span>
                  {{ point }}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
const comparisons = [
  {
    vs: 'ShipFast / Boilerplates',
    ours: [
      'Helps with the marketing side of your launch',
      'Works with any tech stack',
      'From landing page to your first month and beyond',
      'AI drafts texts about your own product'
    ],
    other: [
      'Great for getting your code set up faster',
      'Usually made for one framework',
      'Finding customers is still up to you'
    ]
  },
  {
    vs: 'Marketing Courses',
    ours: [
      'Tasks instead of lectures: you learn by doing',
      'Most tasks fit in a few hours',
      'Start free, then $29 once',
      'Made for apps and indie products'
    ],
    other: [
      'Great if you like to learn the theory first',
      'You turn the lessons into a plan yourself',
      'Often made for every kind of business'
    ]
  },
  {
    vs: 'Figuring It Out Yourself',
    ours: [
      'A ready-made order to follow',
      'AI writes the first draft',
      'You always know the next step',
      'Templates to copy, so you never start from zero'
    ],
    other: [
      'Free, and you learn a lot',
      'It takes more time to find what works',
      'Easy to get lost in all the options'
    ]
  }
]
</script>

<style scoped>
.section {
  padding: 6rem 1.5rem;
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
  font-size: clamp(2rem, 5vw, 2.75rem);
  font-weight: 800;
  line-height: 1.15;
  margin-bottom: 0.5rem;
  color: var(--cyberpunk-text);
  letter-spacing: -1px;
}

.comparison__grid {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.comparison__card {
  padding: 2rem;
}

.comparison__vs-header {
  margin-bottom: 1.5rem;
}

.comparison__vs-label {
  font-family: var(--font-mono);
  font-size: 0.85rem;
  color: var(--cyberpunk-text-tertiary);
  display: block;
  margin-bottom: 0.25rem;
}

.comparison__vs-name {
  font-family: var(--font-display);
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--cyberpunk-text);
}

.comparison__cols {
  display: grid;
  grid-template-columns: 1fr 1px 1fr;
  gap: 1.5rem;
  align-items: start;
}

.comparison__divider {
  background: var(--cyberpunk-border);
  height: 100%;
  min-height: 120px;
}

.comparison__col-header {
  margin-bottom: 1rem;
}

.comparison__col-badge {
  font-family: var(--font-mono);
  font-size: 0.8rem;
  font-weight: 700;
  padding: 0.2rem 0.5rem;
}

.comparison__col-badge--ours {
  background: #fde3cf;
  color: var(--cyberpunk-primary);
  border: 1px solid var(--cyberpunk-primary);
}

.comparison__col-badge--other {
  background: var(--cyberpunk-dark-secondary);
  color: var(--cyberpunk-text-secondary);
  border: 1px solid var(--cyberpunk-border-strong);
}

.comparison__list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.comparison__list li {
  font-size: 0.875rem;
  line-height: 1.5;
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.comparison__col--ours .comparison__list li {
  color: var(--cyberpunk-text-secondary);
}

.comparison__col--other .comparison__list li {
  color: var(--cyberpunk-text-tertiary);
}

.comparison__icon {
  flex-shrink: 0;
  font-weight: 700;
  font-size: 0.9rem;
}

.comparison__icon--win { color: var(--cyberpunk-primary); }
.comparison__icon--other { color: var(--cyberpunk-text-tertiary); }

@media (max-width: 600px) {
  .comparison__cols {
    grid-template-columns: 1fr;
  }

  .comparison__divider {
    display: none;
  }
}
</style>
