/**
 * First-week tracker (T-1306): visitors, signups and sales per day for 7 days.
 *
 * Stored as one project_data value:
 *   { startDate: 'YYYY-MM-DD', days: { 'YYYY-MM-DD': { visitors, signups, sales } } }
 * A number that was never filled in is absent (or null), which is not the same
 * as 0. Dates are local calendar days, never UTC.
 */

export const DATA_KEY = 'first_week_tracker'
export const WEEK_LENGTH = 7
export const MAX_COUNT = 10_000_000

export const METRICS = [
  { key: 'visitors', label: 'Visitors', color: '#00d9ff' },
  { key: 'signups', label: 'Signups', color: '#ffbe0b' },
  { key: 'sales', label: 'Sales', color: '#00ff88' },
]

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Local calendar date of a Date object as 'YYYY-MM-DD'. */
export function toIsoDate(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** True for a real calendar date written as 'YYYY-MM-DD'. */
export function isIsoDate(value) {
  const match = typeof value === 'string' && value.match(ISO_DATE)
  if (!match) return false
  return toIsoDate(new Date(match[1], match[2] - 1, match[3])) === value
}

/** The 7 dates of the week that begins on startDate. */
export function weekDates(startDate) {
  const [year, month, day] = startDate.split('-').map(Number)
  return Array.from({ length: WEEK_LENGTH }, (_, i) => toIsoDate(new Date(year, month - 1, day + i)))
}

/** 'Sat 2 Jan' */
export function shortDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '')
}

/**
 * Read what a person typed. '' means "not filled in" (null); a whole number
 * from 0 is returned as a number ("1,200" and "1 200" are fine); anything else
 * is undefined (refuse it).
 */
export function parseCount(input) {
  const text = String(input ?? '').trim()
  if (text === '') return null
  if (!/^(\d+|\d{1,3}([ ,]\d{3})+)$/.test(text)) return undefined
  const count = Number(text.replace(/[ ,]/g, ''))
  return count <= MAX_COUNT ? count : undefined
}

const isCount = (value) => Number.isInteger(value) && value >= 0 && value <= MAX_COUNT

/** Make a stored value safe to use. The start date falls back to fallbackStart. */
export function normalizeTracker(stored, fallbackStart) {
  const startDate = isIsoDate(stored?.startDate) ? stored.startDate : fallbackStart
  const days = {}
  for (const [date, entry] of Object.entries(stored?.days || {})) {
    if (!isIsoDate(date)) continue
    const clean = {}
    for (const { key } of METRICS) {
      if (isCount(entry?.[key])) clean[key] = entry[key]
    }
    if (Object.keys(clean).length) days[date] = clean
  }
  return { startDate, days }
}

/** The 7 days of the week, each with null for numbers that are missing. */
export function weekRows(tracker, today) {
  return weekDates(tracker.startDate).map((date, i) => ({
    date,
    dayNumber: i + 1,
    isFuture: date > today,
    ...Object.fromEntries(METRICS.map(({ key }) => [key, tracker.days[date]?.[key] ?? null])),
  }))
}

/** Sum of the filled-in days, and how many days that is. */
export function metricTotal(rows, key) {
  const filled = rows.filter((row) => row[key] !== null)
  return { total: filled.reduce((sum, row) => sum + row[key], 0), days: filled.length }
}

export function hasNumbers(rows) {
  return METRICS.some(({ key }) => metricTotal(rows, key).days > 0)
}

/** Plain-text table of the days so far, for the AI suggestion. */
export function weekSummary(rows) {
  return rows
    .filter((row) => !row.isFuture)
    .map((row) => {
      const values = METRICS.map(({ key }) => `${key} ${row[key] ?? 'not filled in'}`)
      return `Day ${row.dayNumber} (${row.date}): ${values.join(', ')}`
    })
    .join('\n')
}

/** Config for generateAIContent: goes through claude-proxy and its quota. */
export const SUGGESTION_CONFIG = {
  id: 'first-week-suggestion',
  aiConfig: {
    temperature: 0.6,
    maxTokens: 300,
    promptTemplate: `You are a friendly, honest launch coach for an indie developer.
Their product: {app_name}
What it does: {app_description}
Who it is for: {target_audience}

Their launch week so far ("not filled in" means unknown, not zero):
{week_data}

Give ONE suggestion for what to try next. Rules:
- At most 80 words, plain text, no headings or lists.
- Start with one kind, truthful sentence about what you see in the numbers.
- Then one concrete thing they can do tomorrow, and what number to watch.
- Use only the numbers above. Do not quote benchmarks, averages or statistics, and do not promise results.
- If there is too little data to tell, say so and suggest what to measure.`,
  },
}
