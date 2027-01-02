<!-- Small round drawings for the phases and the plans. Decorative only. -->
<template>
  <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
    <circle cx="48" cy="48" r="46" :fill="BACKGROUNDS[name]" />

    <!-- sprout: getting ready -->
    <g v-if="name === 'sprout'">
      <path d="M48 64V42" stroke="#047857" stroke-width="4" stroke-linecap="round" />
      <path d="M48 46c-18 0-22-12-22-19 15-1 22 7 22 19zM48 40c0-12 8-19 22-18 0 9-6 19-22 18z" fill="#34a879" />
      <path d="M30 62h36l-5 19H35z" fill="#c2410c" />
      <path d="M41 71q7 6 14 0" fill="none" stroke="#fff8ee" stroke-width="3" stroke-linecap="round" />
    </g>

    <!-- rocket: launch week -->
    <g v-else-if="name === 'rocket'" transform="rotate(20 48 48)">
      <path d="M42 68c0 8 3 12 6 17 3-5 6-9 6-17z" fill="#f59e0b" />
      <path d="M34 50c-7 3-9 10-8 18l11-6zM62 50c7 3 9 10 8 18l-11-6z" fill="#c2410c" />
      <path d="M48 12c-11 9-16 23-16 37 0 8 2 14 4 19h24c2-5 4-11 4-19 0-14-5-28-16-37z" fill="#fffdf9" stroke="#3a261d" stroke-width="3" stroke-linejoin="round" />
      <path d="M40 42q2.5-3 5 0M51 42q2.5-3 5 0M42 51q6 6 12 0" fill="none" stroke="#3a261d" stroke-width="2.5" stroke-linecap="round" />
    </g>

    <!-- people: first 30 days -->
    <g v-else-if="name === 'people'">
      <path d="M16 74c0-13 7-20 17-20s17 7 17 20z" fill="#e8743b" />
      <path d="M46 74c0-13 7-20 17-20s17 7 17 20z" fill="#34a879" />
      <circle cx="33" cy="42" r="11" fill="#f3c29b" />
      <circle cx="63" cy="42" r="11" fill="#a8603a" />
      <path d="M28 43q5 5 10 0M58 43q5 5 10 0" fill="none" stroke="#3a261d" stroke-width="2.5" stroke-linecap="round" />
      <path d="M48 29c-7-5-9-8-9-11a4.5 4.5 0 019-2 4.5 4.5 0 019 2c0 3-2 6-9 11z" fill="#e0568a" />
    </g>

    <!-- tree: scaling -->
    <g v-else>
      <path d="M48 80V50M48 62l11-9M48 68l-10-8" stroke="#a8603a" stroke-width="6" stroke-linecap="round" />
      <path d="M26 50a14 14 0 013-26 20 20 0 0138 0 14 14 0 013 26z" fill="#34a879" />
      <g fill="#fbbf24">
        <circle cx="36" cy="38" r="4" /><circle cx="50" cy="28" r="4" /><circle cx="61" cy="41" r="4" />
      </g>
      <path d="M28 80h40" stroke="#a8603a" stroke-width="5" stroke-linecap="round" />
    </g>
  </svg>
</template>

<script setup>
defineProps({
  /** 'sprout' | 'rocket' | 'people' | 'tree' */
  name: { type: String, required: true }
})

const BACKGROUNDS = {
  sprout: '#fde7c8',
  rocket: '#fdd9c4',
  people: '#fce4ec',
  tree: '#feeec2'
}
</script>
