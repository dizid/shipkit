import { beforeEach, describe, expect, it } from 'vitest'
import { getPendingPlan, rememberPlanFromQuery, takePostAuthRoute, toPaidPlan } from './plans'

const DASHBOARD = { path: '/dashboard' }
const pricing = (plan) => ({ path: '/pricing', query: { plan } })

beforeEach(() => {
  const data = new Map()
  globalThis.window = {
    sessionStorage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: (key) => data.delete(key)
    }
  }
})

describe('pending plan', () => {
  it('accepts only the paid plans', () => {
    expect(toPaidPlan('launcher')).toBe('launcher')
    expect(toPaidPlan('pro')).toBe('pro')
    for (const bad of ['free', 'toString', '', undefined, ['pro']]) expect(toPaidPlan(bad)).toBeNull()
  })

  it('goes to the dashboard when no plan was picked', () => {
    expect(takePostAuthRoute({ signup: '1' })).toEqual(DASHBOARD)
  })

  it('goes to pricing with the plan from the URL', () => {
    expect(takePostAuthRoute({ signup: '1', plan: 'pro' })).toEqual(pricing('pro'))
  })

  it('falls back to the remembered plan on plain /auth, once', () => {
    rememberPlanFromQuery({ signup: '1', plan: 'launcher' })
    rememberPlanFromQuery({})
    expect(takePostAuthRoute({})).toEqual(pricing('launcher'))
    expect(takePostAuthRoute({})).toEqual(DASHBOARD)
  })

  it('"start free" forgets an earlier paid choice', () => {
    rememberPlanFromQuery({ signup: '1', plan: 'launcher' })
    rememberPlanFromQuery({ signup: '1' })
    expect(getPendingPlan({})).toBeNull()
  })

  it('still works from the URL when storage is blocked', () => {
    globalThis.window = { get sessionStorage() { throw new Error('blocked') } }
    rememberPlanFromQuery({ plan: 'pro' })
    expect(takePostAuthRoute({ plan: 'pro' })).toEqual(pricing('pro'))
    expect(takePostAuthRoute({})).toEqual(DASHBOARD)
  })
})
