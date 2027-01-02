<template>
  <section id="faq" class="faq section">
    <div class="section__inner">
      <div class="section__header">
        <span class="badge badge-primary">FAQ</span>
        <h2 class="section__title">Good questions, honest answers.</h2>
      </div>

      <div class="faq__list">
        <div
          v-for="(item, i) in faqs"
          :key="i"
          class="faq__item"
          :class="{ 'faq__item--open': openIndex === i }"
        >
          <button class="faq__question" @click="toggle(i)" :aria-expanded="openIndex === i">
            <span>{{ item.q }}</span>
            <span class="faq__icon" aria-hidden="true">{{ openIndex === i ? '−' : '+' }}</span>
          </button>
          <div class="faq__answer" v-show="openIndex === i">
            <p>{{ item.a }}</p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref } from 'vue'

const openIndex = ref(null)

function toggle(i) {
  openIndex.value = openIndex.value === i ? null : i
}

const faqs = [
  {
    q: 'Do I need to be a marketer to use LaunchPilot?',
    a: 'Not at all. LaunchPilot is built by a developer, for developers. Every task is explained in plain English, with clear steps. You answer a few questions about your product and the AI writes a first draft, which you can change as much as you like.'
  },
  {
    q: 'What if my app is already launched?',
    a: 'That\'s fine. Skip the Phase 1 tasks you\'ve already done and go on with the later phases (those are in the paid plans). There is no fixed timeline, so you can join at any stage.'
  },
  {
    q: 'Is the $29 really a one-time payment?',
    a: 'Yes. No hidden subscriptions. Pay once, access all 33 tasks forever. Updates to existing tasks are included at no extra cost. The Pro plan ($9/mo) is for the Phase 4 scaling tasks — and it\'s fully optional.'
  },
  {
    q: 'What tech stack does LaunchPilot work with?',
    a: 'All of them. LaunchPilot is about finding users, not about code. It makes no difference if you built your app in Rails, Next.js, Flutter or plain PHP.'
  },
  {
    q: 'How is this different from just reading blog posts?',
    a: 'Blog posts are great for ideas, but you still have to turn them into a plan. LaunchPilot gives you the tasks in order, and the AI drafts the texts for your own product, so you don\'t start from a blank page.'
  },
  {
    q: 'How long does it take to go through the checklist?',
    a: 'Go at your own pace. Most tasks take a few hours, and each one shows a time estimate. Phase 1 adds up to roughly 15 to 23 hours. The later phases you can do alongside building.'
  },
  {
    q: 'Can I get a refund if it\'s not for me?',
    a: 'Yes. Every paid plan has a 30-day money-back guarantee, no questions asked. Email marc@dizid.com and you get your money back.'
  },
  {
    q: 'What happens after I sign up?',
    a: 'You create a project for your app, answer a few questions about it, and land on your Phase 1 checklist. Pick a task, do a few steps, and come back whenever you have time.'
  }
]
</script>

<style scoped>
.section {
  padding: 6rem 1.5rem;
  background: var(--cyberpunk-dark-secondary);
}

.section__inner {
  max-width: 760px;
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
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  font-weight: 800;
  line-height: 1.2;
  color: var(--cyberpunk-text);
  letter-spacing: -1px;
}

.faq__list {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.faq__item {
  border-bottom: 1px solid var(--cyberpunk-border);
}

.faq__item:first-child {
  border-top: 1px solid var(--cyberpunk-border);
}

.faq__question {
  width: 100%;
  background: transparent;
  border: none;
  padding: 1.25rem 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  text-align: left;
  cursor: pointer;
  font-size: 0.975rem;
  font-weight: 600;
  color: var(--cyberpunk-text);
  font-family: var(--font-body);
  transition: color 0.2s;
}

.faq__question:hover {
  color: var(--cyberpunk-primary);
}

.faq__item--open .faq__question {
  color: var(--cyberpunk-primary);
}

.faq__icon {
  flex-shrink: 0;
  font-size: 1.25rem;
  font-weight: 300;
  color: var(--cyberpunk-primary);
  font-family: var(--font-mono);
  width: 20px;
  text-align: center;
}

.faq__answer {
  padding-bottom: 1.25rem;
}

.faq__answer p {
  color: var(--cyberpunk-text-secondary);
  font-size: 0.925rem;
  line-height: 1.7;
  margin: 0;
}
</style>
