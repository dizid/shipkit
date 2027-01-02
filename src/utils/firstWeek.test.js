import { describe, it, expect } from 'vitest'
import {
  toIsoDate, isIsoDate, weekDates, parseCount, normalizeTracker, weekRows,
  metricTotal, hasNumbers, weekSummary,
} from './firstWeek.js'

describe('dates', () => {
  it('uses the local calendar day', () => {
    expect(toIsoDate(new Date(2027, 0, 2, 0, 30))).toBe('2027-01-02')
  })

  it('runs 7 days across a month and year end', () => {
    expect(weekDates('2026-12-29')).toEqual([
      '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04',
    ])
  })

  it('refuses dates that do not exist', () => {
    expect(isIsoDate('2027-02-28')).toBe(true)
    expect(isIsoDate('2027-02-30')).toBe(false)
    expect(isIsoDate('soon')).toBe(false)
    expect(isIsoDate(null)).toBe(false)
  })
})

describe('parseCount', () => {
  it('reads whole numbers and thousands separators', () => {
    expect(parseCount('0')).toBe(0)
    expect(parseCount(' 42 ')).toBe(42)
    expect(parseCount('1,200')).toBe(1200)
    expect(parseCount('1 200')).toBe(1200)
  })

  it('treats empty as not filled in', () => {
    expect(parseCount('')).toBeNull()
    expect(parseCount(null)).toBeNull()
  })

  it('refuses everything else', () => {
    for (const bad of ['-1', '1.5', '1,5', 'ten', '1e3', '99999999999']) {
      expect(parseCount(bad)).toBeUndefined()
    }
  })
})

describe('tracker', () => {
  const stored = {
    startDate: '2027-01-01',
    days: {
      '2027-01-01': { visitors: 40, signups: 3, sales: 0 },
      '2027-01-03': { visitors: 12, signups: -4, sales: 'many' },
      'junk': { visitors: 1 },
    },
  }
  const rows = weekRows(normalizeTracker(stored, '2027-05-05'), '2027-01-03')

  it('falls back to the given start date', () => {
    expect(normalizeTracker(null, '2027-05-05')).toEqual({ startDate: '2027-05-05', days: {} })
    expect(normalizeTracker({ startDate: 'x' }, '2027-05-05').startDate).toBe('2027-05-05')
  })

  it('allows missing days and keeps 0 apart from missing', () => {
    expect(rows).toHaveLength(7)
    expect(rows[0].sales).toBe(0)
    expect(rows[1].visitors).toBeNull()
    expect(rows[2]).toMatchObject({ visitors: 12, signups: null, sales: null })
    expect(rows.map((row) => row.isFuture)).toEqual([false, false, false, true, true, true, true])
  })

  it('totals only filled-in days', () => {
    expect(metricTotal(rows, 'visitors')).toEqual({ total: 52, days: 2 })
    expect(metricTotal(rows, 'sales')).toEqual({ total: 0, days: 1 })
    expect(hasNumbers(rows)).toBe(true)
    expect(hasNumbers(weekRows(normalizeTracker(null, '2027-01-01'), '2027-01-03'))).toBe(false)
  })

  it('summarises the days so far without inventing zeros', () => {
    const summary = weekSummary(rows)
    expect(summary.split('\n')).toHaveLength(3)
    expect(summary).toContain('Day 2 (2027-01-02): visitors not filled in')
  })
})
