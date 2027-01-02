<template>
  <main class="lpg">
    <header class="lpg__top">
      <router-link to="/" class="lpg__logo">LaunchPilot</router-link>
      <router-link to="/pricing" class="lpg__toplink">Pricing</router-link>
    </header>

    <div class="lpg__inner">
      <span class="lpg__pill">Free · no sign-up</span>
      <h1>Free launch post generator</h1>
      <p class="lpg__lead">
        Tell us about your app and get ready-to-edit posts for X, Product Hunt, Hacker News,
        Reddit and LinkedIn. They are fill-in templates, not AI, and your text stays in your browser.
      </p>

      <form class="lpg__card" @submit.prevent="generate">
        <label v-for="field in FIELDS" :key="field.id" class="lpg__label" :for="`lpg-${field.id}`">
          <span>{{ field.label }} <small v-if="!field.required">(optional)</small></span>
          <input
            :id="`lpg-${field.id}`"
            v-model="form[field.id]"
            :type="field.type || 'text'"
            :placeholder="field.placeholder"
            :maxlength="field.max"
            :required="field.required"
          />
        </label>
        <button type="submit" class="lpg__btn">Write my launch posts</button>
      </form>

      <section v-if="posts.length" ref="results" class="lpg__results" aria-live="polite">
        <div class="lpg__results-head">
          <h2>Your posts</h2>
          <button type="button" class="lpg__btn lpg__btn--light" @click="nextVariant">Try another wording</button>
        </div>
        <p class="lpg__hint">Edit them before you post: your own words always work best.</p>

        <article v-for="post in posts" :key="post.id" class="lpg__card">
          <h3>{{ post.platform }}</h3>
          <p class="lpg__hint">{{ post.tip }}</p>
          <div v-for="field in post.fields" :key="field.id" class="lpg__output">
            <div class="lpg__output-head">
              <label :for="`out-${post.id}-${field.id}`">{{ field.label }}</label>
              <span v-if="field.limit" :class="{ 'lpg__over': lengthOf(post, field) > field.limit }">
                {{ lengthOf(post, field) }} / {{ field.limit }}
              </span>
            </div>
            <textarea :id="`out-${post.id}-${field.id}`" v-model="field.text" :rows="rowsFor(field.text)" />
            <button type="button" class="lpg__btn lpg__btn--light" @click="copy(post, field)">
              {{ copied === `${post.id}-${field.id}` ? 'Copied ✓' : `Copy ${field.label.toLowerCase()}` }}
            </button>
          </div>
        </article>
        <p v-if="copyError" class="lpg__over" role="alert">{{ copyError }}</p>
      </section>

      <section class="lpg__card lpg__upsell">
        <h2>The post is one step. Launch day has more.</h2>
        <p>
          This generator is free. <strong>Launcher is $29, paid once</strong>, and adds guided tasks
          for launch and growth:
        </p>
        <ul>
          <li>Launch day playbook</li>
          <li>Press and newsletter outreach</li>
          <li>Community seeding and a launch pricing strategy</li>
          <li>Launch week email sequence</li>
          <li>400 AI generations a month</li>
        </ul>
        <router-link :to="launcherLink" class="lpg__btn" @click="trackCtaClick('launch-posts-launcher')">
          Get Launcher — $29
        </router-link>
        <p class="lpg__hint">
          Not ready to buy? <router-link to="/auth?signup=1" @click="trackCtaClick('launch-posts-free')">Start with the 5 free pre-launch tasks</router-link>.
        </p>
      </section>
    </div>
  </main>
</template>

<script setup>
import { computed, nextTick, reactive, ref } from 'vue'
import { useAnalytics } from '@/composables/useAnalytics'
import { useSeo } from '@/composables/useSeo'
import { useAuthStore } from '@/stores/authStore'
import { buildLaunchPosts, xLength } from '@/utils/launchPosts'
import { signupLinkFor } from '@/utils/plans'

// Same text as the prerendered tags in scripts/generate-static-pages.mjs
useSeo({
  title: 'Free Launch Post Generator',
  description: 'Free, no sign-up: ready-to-edit launch posts for X, Product Hunt, Hacker News, Reddit and LinkedIn from a few facts about your app.',
  path: '/launch-post-generator/'
})

const FIELDS = [
  { id: 'name', label: 'Product name', placeholder: 'Tally Bee', max: 40, required: true },
  { id: 'what', label: 'What does it do? One sentence', placeholder: 'Tally Bee turns receipts into a tax-ready spreadsheet', max: 160, required: true },
  { id: 'audience', label: 'Who is it for?', placeholder: 'freelancers', max: 60, required: true },
  { id: 'link', label: 'Link', placeholder: 'https://yourapp.com', type: 'url', max: 200, required: true },
  { id: 'why', label: 'Why did you build it? One sentence', placeholder: 'I lost a weekend every quarter typing receipts', max: 200 },
  { id: 'price', label: 'Price', placeholder: 'Free for 20 receipts a month', max: 80 }
]

const { trackCtaClick, trackToolUse } = useAnalytics()
const authStore = useAuthStore()

const form = reactive(Object.fromEntries(FIELDS.map((field) => [field.id, ''])))
const posts = ref([])
const results = ref(null)
const variant = ref(0)
const copied = ref('')
const copyError = ref('')

// A signed-in visitor goes straight to the payment step on the pricing page
const launcherLink = computed(() =>
  authStore.user ? { path: '/pricing', query: { plan: 'launcher' } } : signupLinkFor('launcher')
)

function build() {
  copied.value = ''
  copyError.value = ''
  posts.value = buildLaunchPosts(form, variant.value)
}

async function generate() {
  variant.value = 0
  build()
  trackToolUse('launch_post_generator')
  await nextTick()
  results.value.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function nextVariant() {
  variant.value += 1
  build()
}

// X counts a link as 23 characters, the other sites count every character
function lengthOf(post, field) {
  return post.id === 'x' ? xLength(field.text, form.link.trim()) : field.text.length
}

function rowsFor(text) {
  const wrapped = text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 30)), 0)
  return Math.max(2, wrapped)
}

async function copy(post, field) {
  copyError.value = ''
  try {
    await navigator.clipboard.writeText(field.text)
    copied.value = `${post.id}-${field.id}`
  } catch {
    copyError.value = 'Copying is blocked in this browser. Select the text and copy it by hand.'
  }
}
</script>

<style scoped>
/* Warm and friendly, same colours as the "liever maken" theme. main.css squares
   every corner with !important, so the radius rules need it too. */
.lpg {
  min-height: 100vh;
  background: #fff8ee;
  color: #3a261d;
  color-scheme: light;
  font-family: var(--font-body);
}

.lpg__top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  max-width: 720px;
  margin: 0 auto;
  padding: 1rem 1.25rem;
}

.lpg__logo,
.lpg__toplink {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: #3a261d;
  font-weight: 700;
  text-decoration: none;
}

.lpg__logo { font-family: var(--font-display); }

.lpg__inner {
  max-width: 720px;
  margin: 0 auto;
  padding: 1rem 1.25rem 4rem;
}

.lpg__pill {
  display: inline-block;
  padding: 0.35rem 0.9rem;
  background: #feeec2;
  border: 1px solid #f2cf72;
  border-radius: 999px !important;
  font-size: 0.85rem;
  font-weight: 600;
}

.lpg h1,
.lpg h2,
.lpg h3 {
  color: #3a261d;
  font-family: var(--font-display);
  letter-spacing: 0;
  line-height: 1.2;
  text-wrap: balance;
}

.lpg h1 { font-size: clamp(1.75rem, 7vw, 2.6rem); margin: 0.9rem 0 0.75rem; }
.lpg h2 { font-size: 1.3rem; margin: 0; }
.lpg h3 { font-size: 1.05rem; margin: 0; }

.lpg__lead,
.lpg__hint { color: #5e473a; line-height: 1.6; }

.lpg__hint { font-size: 0.9rem; margin: 0.35rem 0 0; }

.lpg__card {
  margin-top: 1.25rem;
  padding: 1.25rem;
  background: #fffdf9;
  border: 1px solid #f0dcc3;
  border-radius: 20px !important;
  box-shadow: 0 10px 30px rgba(138, 75, 8, 0.1);
}

.lpg__label {
  display: block;
  margin-bottom: 1rem;
  font-weight: 600;
  font-size: 0.95rem;
}

.lpg__label small { font-weight: 400; color: #725b4b; }

.lpg input,
.lpg textarea {
  display: block;
  width: 100%;
  margin-top: 0.35rem;
  padding: 0.7rem 0.85rem;
  background: #ffffff;
  color: #3a261d;
  border: 2px solid #b08a68;
  border-radius: 12px !important;
  font-family: var(--font-body);
  font-size: 1rem;
  font-weight: 400;
}

.lpg textarea { line-height: 1.5; resize: vertical; field-sizing: content; }

.lpg input::placeholder { color: #8d7565; }

.lpg input:focus,
.lpg textarea:focus {
  border-color: #b93c0a;
  box-shadow: none;
}

.lpg__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 0.7rem 1.4rem;
  background: #b93c0a;
  color: #ffffff;
  border: 2px solid #b93c0a;
  border-radius: 999px !important;
  font-family: var(--font-body);
  font-size: 1rem;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.lpg__btn:hover { background: #8f2f08; border-color: #8f2f08; }

.lpg__btn--light {
  min-height: 44px;
  background: transparent;
  color: #9f3407;
  font-size: 0.9rem;
}

.lpg__btn--light:hover { background: #fdf0df; border-color: #8f2f08; }

.lpg a:focus-visible,
.lpg button:focus-visible {
  outline: 3px solid #b93c0a;
  outline-offset: 3px;
}

form .lpg__btn { width: 100%; }

.lpg__results { margin-top: 2.5rem; scroll-margin-top: 1rem; }

.lpg__results-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: space-between;
  align-items: center;
}

.lpg__output { margin-top: 1rem; }

.lpg__output-head {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-weight: 600;
  font-size: 0.9rem;
}

.lpg__output .lpg__btn { margin-top: 0.5rem; }

.lpg__over { color: #b0185a; font-weight: 700; }

.lpg__upsell { margin-top: 2.5rem; }

.lpg__upsell p,
.lpg__upsell li { line-height: 1.6; }

.lpg__upsell ul {
  margin: 0.75rem 0 1.25rem;
  padding-left: 1.25rem;
  list-style: disc;
}

.lpg__upsell a:not(.lpg__btn) { color: #9f3407; }
</style>
