<template>
  <!-- One small bar chart per number: visitors would otherwise flatten sales to nothing -->
  <div class="space-y-4">
    <figure
      v-for="chart in charts"
      :key="chart.key"
      class="p-3"
      style="background: var(--cyberpunk-surface); border: 1px solid var(--cyberpunk-border);"
      role="img"
      :aria-label="chart.description"
    >
      <figcaption class="flex justify-between items-baseline gap-2 mb-2 text-sm">
        <span class="font-semibold" :style="{ color: chart.color }">{{ chart.label }}</span>
        <span style="color: var(--cyberpunk-text-secondary);">{{ chart.totalText }}</span>
      </figcaption>

      <div class="grid grid-cols-7 gap-1" aria-hidden="true">
        <div v-for="bar in chart.bars" :key="bar.day" class="flex flex-col items-center min-w-0">
          <span class="text-xs" style="font-family: var(--font-mono); color: var(--cyberpunk-text); font-size: 0.65rem;">
            {{ bar.text }}
          </span>
          <div class="w-full flex items-end" style="height: 3.5rem; border-bottom: 1px solid var(--cyberpunk-border-strong);">
            <div class="w-full" :style="{ height: bar.height, background: chart.color }"></div>
          </div>
          <span class="mt-1" style="font-size: 0.65rem; color: var(--cyberpunk-text-secondary);">D{{ bar.day }}</span>
        </div>
      </div>
    </figure>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { METRICS, metricTotal } from '@/utils/firstWeek'

const props = defineProps({
  rows: { type: Array, required: true },
})

// 'en' compact keeps big numbers inside a narrow phone column (12000 -> 12K)
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

const charts = computed(() => METRICS.map(({ key, label, color }) => {
  const highest = Math.max(1, ...props.rows.map((row) => row[key] ?? 0))
  const { total, days } = metricTotal(props.rows, key)
  return {
    key,
    label,
    color,
    totalText: days ? `${total.toLocaleString('en')} in ${days} ${days === 1 ? 'day' : 'days'}` : 'Nothing yet',
    description: `${label} per day: ` + props.rows.map((row) => `day ${row.dayNumber} ${row[key] ?? 'not filled in'}`).join(', '),
    bars: props.rows.map((row) => ({
      day: row.dayNumber,
      text: row[key] === null ? '–' : compact.format(row[key]),
      // A filled-in number above 0 always shows at least a sliver
      height: row[key] ? `${Math.max(4, (row[key] / highest) * 100)}%` : '0',
    })),
  }
}))
</script>
