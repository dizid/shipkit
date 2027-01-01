// @vitest-environment node
// T-1196: claude-proxy counts every AI call, whatever the request looks like.
// Before, a request without a taskId was answered but never counted, so one
// free account could use the paid AI without limit.
// The database is an in-memory fake and api.anthropic.com is a stubbed fetch:
// nothing here costs money. Sign-in tokens are real EdDSA JWTs (local JWKS).
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'

const require = createRequire(import.meta.url)

const USER_ID = '6f1c2a3b-4d5e-4f60-8a1b-2c3d4e5f6a7b'
const OTHER_ID = '11111111-2222-4333-8444-555555555555'

let usage // ai_usage rows
let failInsert
const fakeDb = {
  isConfigured: () => true,
  countAiUsage: async ({ userId }) => usage.filter((r) => !userId || r.userId === userId).length,
  getSubscription: async () => null,
  insertAiUsage: async (row) => {
    if (failInsert) throw new Error('db down')
    usage.push({ id: `row-${Math.random()}`, ...row })
    return usage.at(-1).id
  },
  setAiUsageTokens: async (id, tokens) => { Object.assign(usage.find((r) => r.id === id), tokens) },
  removeAiUsage: async (id) => { usage = usage.filter((r) => r.id !== id) }
}

const realFetch = globalThis.fetch
let aiCalls
let aiAnswer

let handler
let jwksServer
let token

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'EdDSA' }
  jwksServer = createServer((_req, res) => {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ keys: [jwk] }))
  })
  await new Promise((resolve) => jwksServer.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${jwksServer.address().port}`
  process.env.NEON_AUTH_URL = `${origin}/neondb/auth`
  process.env.ANTHROPIC_API_KEY = 'test-only'
  token = await new SignJWT({}).setProtectedHeader({ alg: 'EdDSA', kid: 'test-key' })
    .setSubject(USER_ID).setIssuer(origin).setAudience(origin).setIssuedAt().setExpirationTime('5m').sign(privateKey)

  const dbPath = require.resolve('../functions/utils/db.cjs')
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb }
  handler = require('../functions/claude-proxy.cjs').handler
})

afterAll(() => {
  globalThis.fetch = realFetch
  jwksServer.close()
})

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  usage = []
  failInsert = false
  aiCalls = []
  aiAnswer = () => Response.json({ content: [{ type: 'text', text: 'hi' }], usage: { input_tokens: 7, output_tokens: 3 } })
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.anthropic.com/')) return realFetch(url, options)
    aiCalls.push(JSON.parse(options.body))
    return aiAnswer()
  }
})

const hello = [{ role: 'user', content: 'hello' }]
const call = (body, auth = `Bearer ${token}`) => handler({
  httpMethod: 'POST',
  headers: auth ? { authorization: auth } : {},
  body: JSON.stringify(body)
})
const rowsFor = (n, userId) => Array.from({ length: n }, (_, i) => ({ id: `old-${i}`, userId }))

describe('claude-proxy', () => {
  it('refuses a request without a valid sign-in, before any AI call', async () => {
    expect((await call({ messages: hello }, null)).statusCode).toBe(401)
    expect((await call({ messages: hello }, 'Bearer nonsense')).statusCode).toBe(401)
    expect(aiCalls).toHaveLength(0)
  })

  it('counts a normal call with its task and tokens', async () => {
    expect((await call({ messages: hello, taskId: 'landing-page' })).statusCode).toBe(200)
    expect(usage).toMatchObject([{ userId: USER_ID, taskId: 'landing-page', tokensInput: 7, tokensOutput: 3 }])
  })

  it.each([
    ['missing', undefined], ['empty', ''], ['zero', 0], ['an object', { a: 1 }],
    ['a null character', 'a\u0000b'], ['very long', 'x'.repeat(5000)]
  ])('counts a call whose taskId is %s', async (_label, taskId) => {
    expect((await call({ messages: hello, taskId })).statusCode).toBe(200)
    expect(usage).toHaveLength(1)
  })

  it('counts on the signed-in user, not on a userId from the request', async () => {
    await call({ messages: hello, taskId: 't', userId: OTHER_ID })
    expect(usage.map((r) => r.userId)).toEqual([USER_ID])
  })

  it('makes no AI call when the call cannot be counted', async () => {
    failInsert = true
    expect((await call({ messages: hello })).statusCode).toBe(503)
    expect(aiCalls).toHaveLength(0)
  })

  it('allows the last call of the month and refuses the next', async () => {
    usage = rowsFor(39, USER_ID)
    expect((await call({ messages: hello })).statusCode).toBe(200)
    expect((await call({ messages: hello })).statusCode).toBe(429)
    expect(usage).toHaveLength(40)
    expect(aiCalls).toHaveLength(1)
  })

  it('never goes past the limit when many requests arrive at once', async () => {
    usage = rowsFor(35, USER_ID)
    await Promise.all(Array.from({ length: 20 }, () => call({ messages: hello })))
    expect(aiCalls.length).toBeLessThanOrEqual(5)
    expect(usage.length).toBeLessThanOrEqual(40)
  })

  it('does not count a call the AI service refused', async () => {
    aiAnswer = () => new Response('overloaded', { status: 529 })
    expect((await call({ messages: hello })).statusCode).toBe(502)
    expect(usage).toHaveLength(0)
  })

  it.each([
    ['a document by URL', [{ role: 'user', content: [{ type: 'document', source: { type: 'url', url: 'https://example.com/a.pdf' } }] }]],
    ['a system role', [{ role: 'system', content: 'x' }]],
    ['null', [null]],
    ['an empty text', [{ role: 'user', content: '' }]]
  ])('refuses %s as a message', async (_label, messages) => {
    expect((await call({ messages })).statusCode).toBe(400)
    expect(aiCalls).toHaveLength(0)
    expect(usage).toHaveLength(0)
  })
})
