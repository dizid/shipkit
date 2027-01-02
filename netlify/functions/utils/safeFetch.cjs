// Read-only fetch of a page a user typed in (T-1304, page check).
// The address comes from the user, so this must never reach our own network:
// - only http/https on the normal ports, no user:password in the address
// - every IP a name resolves to must be public, checked inside the socket's own
//   DNS lookup (so the name can't change between check and connect)
// - redirects are followed by hand and checked again at every step
// - one time limit for everything, and a size cap on what we read

const http = require('node:http')
const https = require('node:https')
const dns = require('node:dns')
const net = require('node:net')
const zlib = require('node:zlib')

const TIMEOUT_MS = 7000
const MAX_BYTES = 1024 * 1024
const MAX_REDIRECTS = 4
const MAX_URL_LENGTH = 2048

/** An error whose message is safe to show to the user. */
class PageFetchError extends Error {}

const REFUSED = 'We can only check public web addresses, like https://yourapp.com.'

// IPv4 ranges that are not the public internet
const blockedV4 = new net.BlockList()
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
]) blockedV4.addSubnet(address, prefix, 'ipv4')

// IPv6: only global unicast (2000::/3) is allowed, minus the ranges inside it
// that tunnel to IPv4 or are reserved. Everything else (::1, fc00::/7, fe80::/10,
// ::ffff:a.b.c.d, 64:ff9b::, multicast) is outside 2000::/3.
const globalV6 = new net.BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')
const blockedV6 = new net.BlockList()
for (const [address, prefix] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]
]) blockedV6.addSubnet(address, prefix, 'ipv6')

/** True only for an IP address on the public internet. */
function isPublicAddress(ip) {
  const family = net.isIP(ip)
  if (family === 4) return !blockedV4.check(ip, 'ipv4')
  if (family === 6) return globalV6.check(ip, 'ipv6') && !blockedV6.check(ip, 'ipv6')
  return false
}

/**
 * Turn what the user typed into a URL we are willing to open.
 * "yourapp.com" gets https:// in front.
 * @returns {URL}
 */
function parsePublicUrl(input) {
  let text = String(input ?? '').trim()
  if (!text) throw new PageFetchError('Enter the address of your landing page.')
  if (text.length > MAX_URL_LENGTH) throw new PageFetchError('That address is too long.')
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`

  let url
  try {
    url = new URL(text)
  } catch {
    throw new PageFetchError('That does not look like a web address.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new PageFetchError(REFUSED)
  // url.port is '' for the default port of the protocol
  if (url.port !== '' && url.port !== '80' && url.port !== '443') throw new PageFetchError(REFUSED)
  if (url.username || url.password) throw new PageFetchError(REFUSED)

  const host = url.hostname.replace(/^\[|\]$/g, '')
  // A typed IP address never goes through DNS, so it is checked here
  if (net.isIP(host)) {
    if (!isPublicAddress(host)) throw new PageFetchError(REFUSED)
  } else if (!host.includes('.') || /\.(localhost|local|internal)\.?$/i.test(host)) {
    throw new PageFetchError(REFUSED)
  }
  return url
}

/**
 * dns.lookup that refuses a name as soon as one of its addresses is not public.
 * Used by the socket itself, so what is checked is what gets connected to.
 */
function publicLookup(hostname, options, callback, resolve = dns.lookup) {
  resolve(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err)
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(new PageFetchError(REFUSED))
    }
    if (options.all) return callback(null, addresses)
    callback(null, addresses[0].address, addresses[0].family)
  })
}

/** One GET without following redirects. Resolves with the Node response. */
function requestOnce(url, signal, lookup) {
  const client = url.protocol === 'https:' ? https : http
  return new Promise((resolve, reject) => {
    const req = client.get(url, {
      signal,
      lookup,
      agent: false,
      headers: {
        'User-Agent': 'LaunchPilot-PageCheck/1.0 (+https://launchpilot.dizid.com)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Encoding': 'gzip, br'
      }
    }, resolve)
    req.on('error', reject)
  })
}

/** Read at most maxBytes of the (possibly compressed) body as text. */
async function readCapped(res, maxBytes) {
  const encoding = String(res.headers['content-encoding'] || '').toLowerCase()
  let stream = res
  if (encoding === 'gzip') stream = res.pipe(zlib.createGunzip())
  else if (encoding === 'br') stream = res.pipe(zlib.createBrotliDecompress())
  // pipe() doesn't pass errors on (a timeout aborts res, not the unzipper)
  if (stream !== res) res.on('error', (err) => stream.destroy(err))

  const chunks = []
  let size = 0
  let truncated = false
  for await (const chunk of stream) {
    chunks.push(chunk)
    size += chunk.length
    if (size >= maxBytes) {
      truncated = true
      break
    }
  }
  res.destroy()
  return { html: Buffer.concat(chunks).subarray(0, maxBytes).toString('utf8'), truncated }
}

/**
 * Fetch a public HTML page.
 * @param {string} input - what the user typed
 * @param {object} [deps] - test seams: request(url, signal, lookup), timeoutMs, maxBytes
 * @returns {Promise<{ url: string, html: string, truncated: boolean }>}
 */
async function fetchPublicPage(input, { request = requestOnce, timeoutMs = TIMEOUT_MS, maxBytes = MAX_BYTES } = {}) {
  let url = parsePublicUrl(input)
  const signal = AbortSignal.timeout(timeoutMs)

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await request(url, signal, publicLookup)
      const status = res.statusCode

      if (status >= 300 && status < 400 && res.headers.location) {
        res.destroy()
        // Same checks for the new address as for the typed one
        url = parsePublicUrl(new URL(res.headers.location, url).href)
        continue
      }
      if (status < 200 || status >= 300) {
        res.destroy()
        throw new PageFetchError(`Your page answered with an error (status ${status}). Check the address and try again.`)
      }
      const type = String(res.headers['content-type'] || '').toLowerCase()
      if (!type.includes('text/html') && !type.includes('application/xhtml+xml')) {
        res.destroy()
        throw new PageFetchError('That address is not a web page (we expected HTML).')
      }
      return { url: url.href, ...(await readCapped(res, maxBytes)) }
    }
    throw new PageFetchError('That address redirects too many times.')
  } catch (err) {
    if (err instanceof PageFetchError) throw err
    if (signal.aborted) throw new PageFetchError('Your page took too long to answer. Try again in a moment.')
    // Never pass network details on to the user
    throw new PageFetchError('We could not reach that page. Check the address and make sure the site is online.')
  }
}

module.exports = { fetchPublicPage, parsePublicUrl, publicLookup, isPublicAddress, PageFetchError, MAX_BYTES }
