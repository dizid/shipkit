<template>
  <div class="min-h-screen" style="background: var(--cyberpunk-dark);">
    <div class="px-4 py-6 max-w-2xl mx-auto">

      <router-link to="/dashboard" class="btn-ghost inline-block mb-4" style="padding: 0.375rem 0.75rem; font-size: 0.8rem;">
        ← Back to dashboard
      </router-link>

      <h1 class="text-2xl font-bold mb-2" style="font-family: var(--font-display); color: var(--cyberpunk-text);">
        Is your landing page ready?
      </h1>
      <p class="mb-2" style="color: var(--cyberpunk-text-secondary);">
        Paste the address and we'll tell you what is still missing before launch day:
        title, description, share image, signup form and phone view.
      </p>
      <p class="mb-6 text-sm" style="color: var(--cyberpunk-highlight);">
        <template v-if="subscriptionStore.isFree">
          Free shows the first 2 missing things. Launcher ($29 one-time) or Pro ($9/month) shows all of them.
        </template>
        <template v-else>Your plan shows every finding.</template>
      </p>

      <form class="flex flex-col sm:flex-row gap-3 mb-6" @submit.prevent="runCheck">
        <label for="page-url" class="sr-only">Landing page address</label>
        <input
          id="page-url"
          v-model="url"
          type="text"
          inputmode="url"
          autocomplete="url"
          autocapitalize="off"
          spellcheck="false"
          placeholder="yourapp.com"
          class="flex-1 min-w-0"
          maxlength="2000"
        />
        <button type="submit" class="btn-primary whitespace-nowrap" :disabled="isChecking || !url.trim()">
          {{ isChecking ? 'Looking…' : 'Check my page' }}
        </button>
      </form>

      <p v-if="error" role="alert" class="p-4 mb-6 text-sm" style="border: 1px solid var(--cyberpunk-accent-light); color: var(--cyberpunk-text);">
        {{ error }}
      </p>

      <section v-if="result" aria-live="polite" class="mb-8">
        <h2 class="text-lg font-bold mb-1" style="font-family: var(--font-display); color: var(--cyberpunk-text);">
          {{ headline }}
        </h2>
        <p class="text-xs mb-3 break-all" style="color: var(--cyberpunk-text-secondary);">Checked: {{ result.url }}</p>

        <ul class="space-y-2">
          <li
            v-for="finding in result.findings"
            :key="finding.id"
            class="p-4"
            style="background: var(--cyberpunk-surface); border: 1px solid var(--cyberpunk-border);"
          >
            <div class="font-semibold mb-1" style="color: var(--cyberpunk-text);">{{ finding.label }}</div>
            <p class="text-sm mb-2" style="color: var(--cyberpunk-text-secondary);">{{ finding.detail }}</p>
            <router-link :to="taskLink(finding.taskId)" class="text-sm text-primary underline">
              Fix it with: {{ taskTitle(finding.taskId) }} →
            </router-link>
            <p v-if="completedIds.has(finding.taskId)" class="text-xs mt-2" style="color: var(--cyberpunk-highlight);">
              You ticked that task off, so this one may be worth a second look.
            </p>
          </li>
        </ul>

        <div v-if="result.hiddenCount" class="p-4 mt-3 text-sm" style="border: 1px solid var(--cyberpunk-highlight); color: var(--cyberpunk-text);">
          {{ result.hiddenCount }} more {{ result.hiddenCount === 1 ? 'thing is' : 'things are' }} missing.
          Launcher ($29 one-time) or Pro ($9/month) shows {{ result.hiddenCount === 1 ? 'it' : 'them' }}.
          <router-link to="/pricing" class="text-primary underline whitespace-nowrap">See plans →</router-link>
        </div>

        <p v-if="result.passed.length" class="text-sm mt-3" style="color: var(--cyberpunk-text-secondary);">
          Already there: {{ result.passed.map((item) => item.label.toLowerCase()).join(', ') }}. Nice work.
        </p>

        <p class="text-xs mt-4" style="color: var(--cyberpunk-text-secondary);">
          We read your page as your server sends it, without running JavaScript. Phone view means we found the
          viewport tag; do open the page on your own phone too.<template v-if="result.truncated"> Your page is very large,
          so we only read the first part.</template>
        </p>
      </section>

      <section v-if="openTasks.length">
        <h2 class="text-lg font-bold mb-3" style="font-family: var(--font-display); color: var(--cyberpunk-text);">
          Still open on your launch list ({{ openTasks.length }})
        </h2>
        <ul class="space-y-2">
          <li v-for="task in openTasks.slice(0, 5)" :key="task.id">
            <router-link
              :to="taskLink(task.id)"
              class="block p-3 text-sm"
              style="background: var(--cyberpunk-surface); border: 1px solid var(--cyberpunk-border); color: var(--cyberpunk-text);"
            >
              {{ task.icon }} {{ task.title }} →
            </router-link>
          </li>
        </ul>
        <p v-if="openTasks.length > 5" class="text-sm mt-2" style="color: var(--cyberpunk-text-secondary);">
          And {{ openTasks.length - 5 }} more on your dashboard.
        </p>
      </section>

    </div>
  </div>
</template>

<script>
import { shallowRef } from 'vue'

// Kept while the app is open, so opening a task and coming back doesn't lose
// the result (or cost another check). Tied to the user and project it was for.
const lastCheck = shallowRef(null)
</script>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { useProjectStore } from '@/stores/projectStore'
import { useSubscriptionStore } from '@/stores/subscriptionStore'
import { getAuthHeaders } from '@/utils/supabase'
import { tasks, findTask } from '@/tasks/index.js'

const authStore = useAuthStore()
const projectStore = useProjectStore()
const subscriptionStore = useSubscriptionStore()

const owner = computed(() => `${authStore.user?.id}:${projectStore.currentProjectId}`)
const saved = lastCheck.value?.owner === owner.value ? lastCheck.value : null

const url = ref(saved?.input || '')
const result = computed(() => (lastCheck.value?.owner === owner.value ? lastCheck.value.result : null))
const isChecking = ref(false)
const error = ref('')

onMounted(() => subscriptionStore.initialize())

const completedIds = computed(() => new Set(
  Object.entries(projectStore.currentProjectTasks || {})
    .filter(([, state]) => state?.completed)
    .map(([id]) => id)
))

// Open = not ticked off, not removed from the project, and part of the user's plan
const openTasks = computed(() => tasks.filter((task) =>
  !completedIds.value.has(task.id) &&
  !projectStore.currentProjectTasks?.[task.id]?.removed &&
  subscriptionStore.canAccessTask(task.tier)
))

const headline = computed(() => {
  const count = result.value.findings.length + result.value.hiddenCount
  if (count === 0) return 'All five are there. Well done!'
  return count === 1 ? 'Almost there: 1 thing is missing' : `${count} things are still missing`
})

const taskTitle = (taskId) => findTask(taskId)?.title || 'the matching task'
const taskLink = (taskId) => ({ name: 'TaskDetail', params: { taskId } })

const runCheck = async () => {
  if (isChecking.value) return
  isChecking.value = true
  error.value = ''
  lastCheck.value = null
  const input = url.value.trim()

  try {
    const response = await fetch('/.netlify/functions/page-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
      body: JSON.stringify({ url: input })
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error)
    lastCheck.value = { owner: owner.value, input, result: data }
  } catch (err) {
    // SyntaxError = the server answered with something other than JSON
    error.value = err instanceof SyntaxError || !err.message
      ? 'The check did not work this time. Please try again.'
      : err.message
  } finally {
    isChecking.value = false
  }
}
</script>
