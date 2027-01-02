// @vitest-environment node
// T-1304: the page check may only reach public addresses, and a free account
// only ever receives two findings. No real network: DNS and HTTP are faked.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import { createRequire } from 'node:module'
import { Readable } from 'node:stream'
import { gzipSync } from 'node:zlib'

const require = createRequire(import.meta.url)
const { fetchPublicPage, parsePublicUrl, publicLookup, isPublicAddress } = require('../functions/utils/safeFetch.cjs')
const { checkPage } = require('../functions/utils/pageChecks.cjs')

const FULL_PAGE = `<!doctype html><html><head><title>My app</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name='description' content="Does things > fast">
<meta property="og:image" content="https://x.test/og.png"></head>
<body><h1>Hello</h1><form><input type="email" name="email"></form></body></html>`

/** A fake Node response. */
function response(statusCode, headers, body = '') {
  const res = Readable.from([Buffer.from(body)])
  res.statusCode = statusCode
  res.headers = headers
  return res
}
const html = (body) => response(200, { 'content-type': 'text/html; charset=utf-8' }, body)

/** dns.lookup that answers with the given addresses. */
const resolvesTo = (...addresses) => (_host, _options, cb) =>
  cb(null, addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })))
const lookup = (dnsFake) => new Promise((resolve) =>
  publicLookup('app.example.com', {}, (err, address) => resolve({ err, address }), dnsFake))

describe('addresses', () => {
  it.each([
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
    '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', 'nonsense'
  ])('treats %s as not public', (ip) => {
    expect(isPublicAddress(ip)).toBe(false)
  })

  it.each(['8.8.8.8', '93.184.215.14', '2606:4700:4700::1111'])('treats %s as public', (ip) => {
    expect(isPublicAddress(ip)).toBe(true)
  })

  it.each([
    'http://localhost:80', 'localhost', 'http://127.0.0.1', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/',
    'http://[::ffff:169.254.169.254]/', 'http://169.254.169.254/latest/meta-data/', 'http://printer.local',
    'http://db.internal/', 'https://example.com:8080', 'ftp://example.com', 'file:///etc/passwd',
    'https://user:pass@example.com'
  ])('refuses %s', (input) => {
    expect(() => parsePublicUrl(input)).toThrow(/public web addresses|web address/)
  })

  it('adds https:// to a bare domain', () => {
    expect(parsePublicUrl(' example.com/start ').href).toBe('https://example.com/start')
  })

  it('refuses a public name that points to a private address', async () => {
    expect((await lookup(resolvesTo('10.0.0.5'))).err.message).toMatch(/public web addresses/)
    expect((await lookup(resolvesTo('8.8.8.8', '127.0.0.1'))).err.message).toMatch(/public web addresses/)
    expect((await lookup(resolvesTo('8.8.8.8'))).address).toBe('8.8.8.8')
  })

  it('refuses a name resolving to a private address through the real request path', async () => {
    // localtest.me-style name, faked at the lookup the socket uses
    const dns = require('node:dns')
    const spy = vi.spyOn(dns, 'lookup').mockImplementation(resolvesTo('127.0.0.1'))
    await expect(fetchPublicPage('http://sneaky.example.com')).rejects.toThrow(/public web addresses/)
    spy.mockRestore()
  })
})

describe('fetchPublicPage', () => {
  it('refuses a redirect to a private address', async () => {
    const request = vi.fn().mockResolvedValue(response(302, { location: 'http://169.254.169.254/' }))
    await expect(fetchPublicPage('example.com', { request })).rejects.toThrow(/public web addresses/)
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('follows a public redirect and reports the final address', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(response(301, { location: '/home' }))
      .mockResolvedValueOnce(html('<title>x</title>'))
    expect((await fetchPublicPage('example.com', { request })).url).toBe('https://example.com/home')
  })

  it('stops after too many redirects', async () => {
    const request = vi.fn().mockImplementation(async () => response(302, { location: '/again' }))
    await expect(fetchPublicPage('example.com', { request })).rejects.toThrow(/too many times/)
  })

  it('caps the size, also after unzipping', async () => {
    const request = async () => response(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' },
      gzipSync('a'.repeat(5_000_000)))
    const page = await fetchPublicPage('example.com', { request, maxBytes: 1000 })
    expect(page.html).toHaveLength(1000)
    expect(page.truncated).toBe(true)
  })

  it('gives up on a slow page', async () => {
    const request = (_url, signal) => new Promise((_resolve, reject) =>
      signal.addEventListener('abort', () => reject(new Error('aborted'))))
    await expect(fetchPublicPage('example.com', { request, timeoutMs: 20 })).rejects.toThrow(/too long/)
  })

  it('refuses things that are not HTML and hides network errors', async () => {
    await expect(fetchPublicPage('example.com', { request: async () => response(200, { 'content-type': 'application/json' }) }))
      .rejects.toThrow(/not a web page/)
    await expect(fetchPublicPage('example.com', { request: async () => { throw new Error('ECONNREFUSED 1.2.3.4') } }))
      .rejects.toThrow(/^We could not reach that page/)
  })
})

describe('checkPage', () => {
  it('passes a complete page', () => {
    expect(checkPage(FULL_PAGE).missing).toEqual([])
    expect(checkPage(FULL_PAGE).passed).toHaveLength(5)
  })

  it('finds everything missing on an empty page and links a task to each', () => {
    const { missing } = checkPage('<html><body><svg><title></title></svg><!-- <input type=email> --></body></html>')
    expect(missing.map((m) => m.id)).toEqual(['title', 'description', 'share-image', 'signup', 'phone-view'])
    expect(missing.every((m) => m.taskId.startsWith('phase1-'))).toBe(true)
  })

  it('ignores tags inside scripts and recognises a hosted form', () => {
    const page = '<script>const a = \'<meta name="description" content="x"><input type="email">\'</script>'
    expect(checkPage(page).missing.map((m) => m.id)).toContain('signup')
    expect(checkPage(page).missing.map((m) => m.id)).toContain('description')
    const hosted = '<iframe src="https://tally.so/embed/abc"></iframe>'
    expect(checkPage(hosted).missing.map((m) => m.id)).not.toContain('signup')
  })

  it('admits it cannot see a form added by a script', () => {
    const { missing } = checkPage('<div id="app"></div><script src="/a.js"></script>')
    expect(missing.find((m) => m.id === 'signup').detail).toMatch(/If a script adds your form/)
  })

  it('stays fast on broken input', () => {
    const started = Date.now()
    for (const junk of ['<meta '.repeat(170_000), `<a ${' '.repeat(1_000_000)}`, '<a x="'.repeat(170_000), '<'.repeat(1_000_000), '<!--'.repeat(250_000)]) {
      checkPage(junk)
    }
    expect(Date.now() - started).toBeLessThan(5000)
  })
})

describe('page-check function', () => {
  let tier
  let used
  let handler
  const fakeDb = {
    insertPageCheck: async () => { used++; return 'row' },
    countPageChecks: async () => used,
    removeAiUsage: async () => { used-- },
    getSubscription: async () => (tier ? { tier } : null)
  }
  const fakeFetch = { ...require('../functions/utils/safeFetch.cjs') }

  beforeAll(() => {
    const mock = (path, exports) => {
      const id = require.resolve(path)
      require.cache[id] = { id, filename: id, loaded: true, exports }
    }
    mock('../functions/utils/db.cjs', fakeDb)
    mock('../functions/utils/auth.cjs', {
      getCorsOrigin: () => 'https://launchpilot.dizid.com',
      verifyAuth: async (event) => {
        if (!event.headers.authorization) throw new Error('no')
        return { userId: 'user-1' }
      }
    })
    fakeFetch.fetchPublicPage = async (input) => ({ url: input, html: '<html></html>', truncated: false })
    mock('../functions/utils/safeFetch.cjs', fakeFetch)
    handler = require('../functions/page-check.cjs').handler
  })

  beforeEach(() => { tier = null; used = 0 })

  const call = async (url = 'example.com', headers = { authorization: 'Bearer t' }) => {
    const res = await handler({ httpMethod: 'POST', headers, body: JSON.stringify({ url }) })
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }

  it('needs a signed-in user', async () => {
    expect((await call('example.com', {})).status).toBe(401)
  })

  it('refuses a private address without spending a check', async () => {
    expect((await call('http://192.168.0.1')).status).toBe(400)
    expect(used).toBe(0)
  })

  it('sends a free account only two findings', async () => {
    const { body } = await call()
    expect(body.findings).toHaveLength(2)
    expect(body.hiddenCount).toBe(3)
    expect(body.passed).toEqual([])
    expect(JSON.stringify(body)).not.toContain('share-image')
  })

  it.each(['launcher', 'pro'])('sends %s everything', async (paidTier) => {
    tier = paidTier
    const { body } = await call()
    expect(body.findings).toHaveLength(5)
    expect(body.hiddenCount).toBe(0)
  })

  it('limits checks per user per day', async () => {
    used = 20
    expect((await call()).status).toBe(429)
    expect(used).toBe(20)
  })
})
