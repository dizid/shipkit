<template>
  <div class="min-h-screen" style="background: var(--cyberpunk-dark);">
    <div class="px-4 py-6 max-w-2xl mx-auto">
      <router-link to="/dashboard" class="btn-ghost inline-block mb-4" style="padding: 0.375rem 0.75rem; font-size: 0.8rem;">
        ← Dashboard
      </router-link>

      <h1 class="text-2xl font-bold mb-2" style="font-family: var(--font-display); color: var(--cyberpunk-text);">
        Your first week
      </h1>
      <p class="mb-6" style="color: var(--cyberpunk-text-secondary); font-size: 0.9rem;">
        Jot down three numbers a day for 7 days and watch your launch take shape.
        Skipped a day? No problem.
      </p>

      <p v-if="status === 'loading'" style="color: var(--cyberpunk-text-secondary);">Loading…</p>

      <div v-else-if="status === 'error'" class="card">
        <p class="mb-3" style="color: var(--cyberpunk-text);">
          We couldn't load your numbers. Nothing is lost.
        </p>
        <button class="btn-primary" @click="load">Try again</button>
      </div>

      <!-- Paid feature: say so plainly -->
      <div v-else-if="status === 'locked'" class="card">
        <h2 class="text-lg font-bold mb-2" style="font-family: var(--font-display); color: var(--cyberpunk-text);">
          Part of Pro, {{ PAID_PLANS.pro.priceLabel }}
        </h2>
        <p class="mb-4" style="color: var(--cyberpunk-text-secondary); font-size: 0.9rem;">
          Pro gives you the first-week tracker: your daily visitors, signups and sales,
          a simple chart, and a suggestion for what to try next when you ask for one.
        </p>
        <router-link :to="{ path: '/pricing', query: { plan: 'pro' } }" class="btn-primary inline-block">
          See Pro
        </router-link>
      </div>

      <template v-else>
        <label for="startDate" class="block text-sm mb-1" style="color: var(--cyberpunk-text);">Day 1 (launch day)</label>
        <input
          id="startDate"
          type="date"
          class="mb-6"
          :value="tracker.startDate"
          @change="changeStartDate($event)"
        />

        <WeekChart :rows="rows" />

        <h2 class="text-lg font-bold mt-8 mb-1" style="font-family: var(--font-display); color: var(--cyberpunk-text);">
          Daily numbers
        </h2>
        <p class="text-sm mb-3" aria-live="polite" :style="{ color: saveMessage.color }">{{ saveMessage.text }}</p>

        <div class="space-y-2">
          <fieldset
            v-for="row in rows"
            :key="row.date"
            class="p-3 min-w-0"
            style="background: var(--cyberpunk-surface); border: 1px solid var(--cyberpunk-border);"
            :style="{ opacity: row.isFuture ? 0.5 : 1 }"
            :disabled="row.isFuture"
          >
            <legend class="text-xs px-1" style="font-family: var(--font-mono); color: var(--cyberpunk-text-secondary);">
              Day {{ row.dayNumber }} · {{ shortDate(row.date) }}{{ row.date === today ? ' · today' : '' }}
            </legend>
            <div class="grid grid-cols-3 gap-2">
              <label v-for="metric in METRICS" :key="metric.key" class="block min-w-0 text-xs" style="color: var(--cyberpunk-text-secondary);">
                {{ metric.label }}
                <input
                  type="text"
                  inputmode="numeric"
                  autocomplete="off"
                  class="w-full mt-1 min-w-0"
                  :value="row[metric.key] ?? ''"
                  :aria-label="`${metric.label}, day ${row.dayNumber}`"
                  @change="changeCount(row.date, metric.key, $event)"
                />
              </label>
            </div>
          </fieldset>
        </div>

        <div class="card mt-8">
          <h2 class="text-lg font-bold mb-2" style="font-family: var(--font-display); color: var(--cyberpunk-text);">
            What should I try next?
          </h2>
          <p class="text-sm mb-3" style="color: var(--cyberpunk-text-secondary);">
            {{ canAsk ? 'Uses one of your monthly AI generations.' : 'Fill in at least one number first.' }}
          </p>
          <button class="btn-primary" :disabled="!canAsk || isAsking" @click="askForSuggestion">
            {{ isAsking ? 'Thinking…' : 'Get a suggestion' }}
          </button>
          <p v-if="suggestionError" role="alert" class="text-sm mt-3" style="color: #ff4d8d;">{{ suggestionError }}</p>
          <div v-if="suggestion" class="mt-4 pt-4" style="border-top: 1px solid var(--cyberpunk-border);">
            <span class="badge badge-highlight" style="font-size: 0.65rem;">AI SUGGESTION</span>
            <p class="mt-2 whitespace-pre-line" style="color: var(--cyberpunk-text); font-size: 0.9rem;">{{ suggestion }}</p>
            <p class="text-xs mt-2" style="color: var(--cyberpunk-text-secondary);">
              An idea from your numbers, not a promise. You know your product best.
            </p>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import WeekChart from './WeekChart.vue'
import { useProjectStore } from '@/stores/projectStore'
import { useSubscriptionStore } from '@/stores/subscriptionStore'
import { getProjectData, saveProjectDataKey } from '@/services/projectService'
import { generateAIContent } from '@/services/aiGeneration'
import { PAID_PLANS } from '@/utils/plans'
import { logger } from '@/utils/logger'
import {
  DATA_KEY, METRICS, SUGGESTION_CONFIG, toIsoDate, isIsoDate, shortDate, parseCount,
  normalizeTracker, weekRows, hasNumbers, weekSummary,
} from '@/utils/firstWeek'

const projectStore = useProjectStore()
const subscriptionStore = useSubscriptionStore()

const status = ref('loading') // loading | error | locked | ready
const tracker = ref(null)
const today = ref(toIsoDate(new Date()))
const saveState = ref('idle') // idle | saving | saved | failed | invalid
const suggestion = ref('')
const suggestionError = ref('')
const isAsking = ref(false)

const projectId = projectStore.currentProjectId
let pendingSave = Promise.resolve()
let saveCount = 0

const rows = computed(() => weekRows(tracker.value, today.value))
const canAsk = computed(() => hasNumbers(rows.value.filter((row) => !row.isFuture)))

const saveMessage = computed(() => ({
  idle: { text: 'Saved to your project as you type.', color: 'var(--cyberpunk-text-secondary)' },
  saving: { text: 'Saving…', color: 'var(--cyberpunk-text-secondary)' },
  saved: { text: 'Saved ✓', color: '#00ff88' },
  failed: { text: "Couldn't save. Check your connection and change a number to try again.", color: '#ff4d8d' },
  invalid: { text: 'Please use whole numbers, 0 or more.', color: '#ff4d8d' },
})[saveState.value])

async function load() {
  status.value = 'loading'
  try {
    await subscriptionStore.initialize()
    if (subscriptionStore.error) throw new Error(subscriptionStore.error)
    if (!subscriptionStore.canAccessTask('pro')) {
      status.value = 'locked'
      return
    }
    // A failed load must not show an empty week: saving it would overwrite the real one
    const stored = await getProjectData(projectId, DATA_KEY)
    today.value = toIsoDate(new Date())
    const launchDate = projectStore.launchDate
    tracker.value = normalizeTracker(stored, isIsoDate(launchDate) ? launchDate : today.value)
    status.value = 'ready'
  } catch (err) {
    logger.error('[FirstWeek] Load failed', err)
    status.value = 'error'
  }
}

/** Save the whole week. Saves run one after another, so an older one never lands last. */
function save() {
  const snapshot = JSON.parse(JSON.stringify(tracker.value))
  const thisSave = ++saveCount
  saveState.value = 'saving'
  pendingSave = pendingSave.then(async () => {
    try {
      await saveProjectDataKey(projectId, DATA_KEY, snapshot)
      if (thisSave === saveCount) saveState.value = 'saved'
    } catch (err) {
      logger.error('[FirstWeek] Save failed', err)
      if (thisSave === saveCount) saveState.value = 'failed'
    }
  })
}

function clearSuggestion() {
  suggestion.value = ''
  suggestionError.value = ''
}

function changeStartDate(event) {
  const value = event.target.value
  if (!isIsoDate(value)) {
    event.target.value = tracker.value.startDate
    return
  }
  tracker.value.startDate = value
  clearSuggestion()
  save()
}

function changeCount(date, key, event) {
  const count = parseCount(event.target.value)
  if (count === undefined) {
    event.target.value = tracker.value.days[date]?.[key] ?? ''
    saveState.value = 'invalid'
    return
  }
  const entry = { ...tracker.value.days[date] }
  if (count === null) delete entry[key]
  else entry[key] = count
  tracker.value.days[date] = entry
  event.target.value = count ?? ''
  clearSuggestion()
  save()
}

async function askForSuggestion() {
  clearSuggestion()
  isAsking.value = true
  try {
    const answer = await generateAIContent(SUGGESTION_CONFIG, {
      // Filled here so an empty project setting never leaves a {placeholder} in the prompt
      app_name: projectStore.projectName || 'not given',
      app_description: projectStore.projectDescription || 'not given',
      target_audience: projectStore.targetAudience || 'not given',
      week_data: weekSummary(rows.value),
    })
    suggestion.value = String(answer).trim()
  } catch (err) {
    suggestionError.value = err.code === 'QUOTA_EXCEEDED'
      ? 'You have used all your AI generations for this month.'
      : err.message
  } finally {
    isAsking.value = false
    subscriptionStore.fetchAIUsage()
  }
}

onMounted(load)
</script>
