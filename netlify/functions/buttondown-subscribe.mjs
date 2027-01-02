// netlify/functions/buttondown-subscribe.mjs
// Public endpoint (POST /api/subscribe): adds an e-mail to Buttondown and to the
// waitlist table (dual-write). No sign-in: landing page visitors have no account,
// so it has a rate limit per visitor (T-1196).

// Netlify's bundler misses the package that db.cjs requires when the function is an
// ES module (502 on every request); naming it here puts it in the bundle.
import '@neondatabase/serverless'
import db from './utils/db.cjs'

// Netlify reads this at build time: keep `path` a literal. A function with its
// own path is not served at /.netlify/functions/..., so the limit can't be
// avoided there. Netlify enforces at most 2 rateLimit rules on a site.
export const config = {
  path: '/api/subscribe',
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] }
}

const MAX_EMAIL_LENGTH = 254
const MAX_TEXT_LENGTH = 100

/** A short text from the form, or undefined for anything else. */
function shortText(value) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, MAX_TEXT_LENGTH) : undefined
}

/** Add the e-mail to Buttondown; true when it is on the list. */
async function addToButtondown(email, source, utm) {
  if (!process.env.BUTTONDOWN_API_KEY) {
    console.warn('[buttondown] BUTTONDOWN_API_KEY not set: skipping Buttondown')
    return false
  }
  try {
    const resp = await fetch('https://api.buttondown.com/v1/subscribers', {
      method: 'POST',
      headers: {
        'Authorization': `Token ${process.env.BUTTONDOWN_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email_address: email,
        type: 'regular',
        metadata: { source: source || 'unknown', ...utm },
        tags: [source || 'landing-page']
      })
    })
    // 409 = already subscribed, which is fine
    if (resp.ok || resp.status === 409) return true
    console.error('[buttondown] API error:', resp.status, await resp.text())
  } catch (err) {
    console.error('[buttondown] Fetch failed:', err.message)
  }
  return false
}

/** Save to the waitlist table (backup + analytics); an e-mail already on it counts as saved. */
async function addToWaitlist(email, source, utm) {
  if (!db.isConfigured()) return false
  try {
    await db.insertWaitlist({
      email,
      source,
      utmSource: utm.source,
      utmMedium: utm.medium,
      utmCampaign: utm.campaign
    })
    return true
  } catch (err) {
    console.error('[buttondown] Waitlist insert error:', err.message)
    return false
  }
}

export default async (req) => {
  // /api/subscribe/ also runs this function, but Netlify doesn't count it for the limit
  if (new URL(req.url).pathname.endsWith('/')) {
    return Response.json({ error: 'Not Found' }, { status: 404 })
  }
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method Not Allowed' }, { status: 405 })
  }

  const body = await req.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim() : ''
  if (email.length > MAX_EMAIL_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Valid email required' }, { status: 400 })
  }

  // Public endpoint: pass on only the known fields, as short texts
  const source = shortText(body.source)
  const utm = {}
  for (const key of ['source', 'medium', 'campaign', 'content', 'term']) {
    const value = shortText(body.utm_data?.[key])
    if (value) utm[key] = value
  }

  const buttondown = await addToButtondown(email, source, utm)
  const waitlist = await addToWaitlist(email, source, utm)

  // At least one write must succeed
  if (!buttondown && !waitlist) {
    return Response.json({ error: 'Failed to subscribe. Please try again.' }, { status: 500 })
  }
  return Response.json({ success: true, buttondown, waitlist })
}
