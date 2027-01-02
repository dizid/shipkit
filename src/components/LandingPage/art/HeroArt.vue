<!-- Friendly hero drawing: a smiling rocket takes off over the hills. Decorative only. -->
<template>
  <svg viewBox="0 0 400 360" aria-hidden="true" focusable="false">
    <circle cx="200" cy="180" r="160" fill="#fde7c8" />
    <!-- sun -->
    <circle cx="316" cy="84" r="30" fill="#fbbf24" />
    <path d="M316 36v9M316 123v9M268 84h9M355 84h9M282 50l6 6M344 112l6 6M350 50l-6 6M288 112l-6 6" stroke="#fbbf24" stroke-width="5" stroke-linecap="round" />
    <!-- clouds -->
    <g fill="#fffdf9">
      <path d="M52 128a18 18 0 0118-18 24 24 0 0145-4 17 17 0 0113 29H66a14 14 0 01-14-7z" />
      <path d="M276 190a14 14 0 0114-14 19 19 0 0136-3 13 13 0 0110 23h-50a11 11 0 01-10-6z" />
    </g>
    <!-- dotted path flown so far -->
    <path d="M92 306c28-8 58-20 78-52" fill="none" stroke="#c2410c" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 12" />
    <!-- hills -->
    <path d="M44 290c48-40 104-40 152-8 40-30 100-34 156 4a160 160 0 01-308 4z" fill="#8ccfa8" />
    <path d="M70 318c60-36 150-34 262-2a160 160 0 01-262 2z" fill="#5fb58a" />
    <!-- rocket -->
    <g transform="rotate(18 206 170)">
      <path d="M190 246c0 22 8 34 16 46 8-12 16-24 16-46z" fill="#fbbf24" />
      <path d="M198 246c0 12 4 20 8 27 4-7 8-15 8-27z" fill="#e8743b" />
      <path d="M170 196c-18 8-24 26-22 48l28-14zM242 196c18 8 24 26 22 48l-28-14z" fill="#c2410c" />
      <path d="M206 66c-30 26-42 62-42 104 0 30 6 56 14 76h56c8-20 14-46 14-76 0-42-12-78-42-104z" fill="#fffdf9" stroke="#3a261d" stroke-width="4" stroke-linejoin="round" />
      <path d="M206 66c-16 14-27 31-34 50h68c-7-19-18-36-34-50z" fill="#e8743b" stroke="#3a261d" stroke-width="4" stroke-linejoin="round" />
      <!-- face -->
      <g fill="none" stroke="#3a261d" stroke-width="4" stroke-linecap="round">
        <path d="M186 160q5-6 10 0M216 160q5-6 10 0M192 178q14 13 28 0" />
      </g>
      <circle cx="182" cy="176" r="6" fill="#f08a7e" opacity=".7" />
      <circle cx="230" cy="176" r="6" fill="#f08a7e" opacity=".7" />
      <path d="M206 226c-12-8-16-13-16-18a8 8 0 0116-3 8 8 0 0116 3c0 5-4 10-16 18z" fill="#e0568a" />
    </g>
    <!-- checklist flag on the hill -->
    <g>
      <path d="M92 306v-62" stroke="#3a261d" stroke-width="4" stroke-linecap="round" />
      <rect x="62" y="200" width="60" height="52" rx="8" fill="#fffdf9" stroke="#3a261d" stroke-width="3" />
      <path d="M71 215l4 4 7-8M71 234l4 4 7-8" fill="none" stroke="#047857" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M91 216h21M91 235h16" stroke="#dcbd98" stroke-width="5" stroke-linecap="round" />
    </g>
  </svg>
</template>
