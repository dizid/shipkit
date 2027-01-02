// @vitest-environment node
// T-1196: the public sign-up form passes on only known, short text fields.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'

const { saved } = vi.hoisted(() => ({ saved: [] }))
vi.mock('../functions/utils/db.cjs', () => ({
  default: { isConfigured: () => true, insertWaitlist: async (row) => { saved.push(row) } }
}))

let handler

beforeAll(async () => {
  delete process.env.BUTTONDOWN_API_KEY // no newsletter call
  handler = (await import('../functions/buttondown-subscribe.mjs')).default
})

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  saved.length = 0
})

const post = (body, path = '/api/subscribe') =>
  handler(new Request(`https://launchpilot.dizid.com${path}`, { method: 'POST', body: JSON.stringify(body) }))

describe('buttondown-subscribe', () => {
  it('saves a normal sign-up', async () => {
    const res = await post({ email: ' a@example.com ', source: 'hero', utm_data: { source: 'x', medium: null, campaign: 'c' } })
    expect(res.status).toBe(200)
    expect(saved).toEqual([{ email: 'a@example.com', source: 'hero', utmSource: 'x', utmMedium: undefined, utmCampaign: 'c' }])
  })

  it.each([
    ['no body', null], ['an array as e-mail', { email: ['a@example.com'] }], ['an object as e-mail', { email: {} }],
    ['a too long e-mail', { email: `${'a'.repeat(250)}@example.com` }], ['no e-mail', { source: 'hero' }]
  ])('refuses %s', async (_label, body) => {
    expect((await post(body)).status).toBe(400)
    expect(saved).toHaveLength(0)
  })

  it('refuses the trailing-slash path, which the rate limit does not count', async () => {
    expect((await post({ email: 'a@example.com' }, '/api/subscribe/')).status).toBe(404)
    expect(saved).toHaveLength(0)
  })

  it('cuts long texts and drops values that are not text', async () => {
    await post({ email: 'a@example.com', source: { x: 1 }, utm_data: { source: 'y'.repeat(5000), campaign: [1] } })
    expect(saved[0].source).toBeUndefined()
    expect(saved[0].utmSource).toHaveLength(100)
    expect(saved[0].utmCampaign).toBeUndefined()
  })
})
