<template>
  <section id="problems" class="problems section">
    <div class="section__inner">
      <div class="section__header">
        <span class="badge badge-accent">Sounds familiar?</span>
        <h2 class="section__title">You built the thing.<br>Now what?</h2>
        <p class="section__subtitle">
          Building it was the part you know. Telling people about it is a different job, and it's normal to get stuck there.
        </p>
      </div>

      <div class="problems__grid">
        <div v-for="problem in problems" :key="problem.title" class="card problems__card">
          <span class="problems__icon" aria-hidden="true">{{ problem.icon }}</span>
          <h3 class="problems__card-title">{{ problem.title }}</h3>
          <p class="problems__card-desc">{{ problem.description }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
const problems = [
  {
    icon: '🗺️',
    title: 'No map for what comes next',
    description:
      'The app is done, but what do you do on Monday? Without a plan, every week starts with guessing.'
  },
  {
    icon: '⏳',
    title: 'Marketing eats your building time',
    description:
      'Writing copy, setting up analytics, posting to directories: it can feel like a second job you never applied for.'
  },
  {
    icon: '🎯',
    title: 'So much advice, no order',
    description:
      'There\'s endless advice online, but it rarely tells you what to do first. That makes it hard to start.'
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

.problems__grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
}

.problems__card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  border-top: 5px solid #f0b3c9;
}

.problems__icon {
  font-size: 2rem;
  line-height: 1;
}

.problems__card-title {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 700;
  color: var(--cyberpunk-text);
  line-height: 1.3;
}

.problems__card-desc {
  color: var(--cyberpunk-text-secondary);
  font-size: 0.9rem;
  line-height: 1.6;
}

@media (max-width: 768px) {
  .problems__grid {
    grid-template-columns: 1fr;
  }
}
</style>
