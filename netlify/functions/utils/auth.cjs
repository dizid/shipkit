/**
 * Shared authentication middleware for Netlify Functions
 * Verifies the Neon Auth (managed Better Auth) JWT from the Authorization header
 * against the auth service's public keys (JWKS). Since T-0951 (2026-12-18);
 * before, this asked the now-deleted Supabase project.
 *
 * Env: NEON_AUTH_URL = the real Neon Auth base URL (https://ep-....neonauth..../neondb/auth),
 * not the /api/auth proxy: tokens carry its origin as issuer and audience.
 */

const { jwtVerify, createRemoteJWKSet } = require('jose')

// JWKS + expected issuer, built once per function instance (jose caches the keys)
let verifier = null
function getVerifier() {
  if (verifier) return verifier
  const authUrl = process.env.NEON_AUTH_URL
  if (!authUrl) return null
  const base = authUrl.replace(/\/+$/, '')
  verifier = {
    jwks: createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`)),
    origin: new URL(base).origin
  }
  return verifier
}

/**
 * Allowed CORS origins
 */
const ALLOWED_ORIGINS = [
  'https://launchpilot.dizid.com',
  'https://launchpilot.marketing',
  'https://www.launchpilot.marketing',
  'http://localhost:3000',
  'http://localhost:3001'
]

/**
 * Get CORS origin from request
 * Returns the request origin if allowed, otherwise returns primary domain
 */
function getCorsOrigin(event) {
  const origin = event.headers?.origin || event.headers?.Origin || ''
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
}

/**
 * Verify authentication from the Neon Auth JWT
 * Extracts the Bearer token from the Authorization header and checks its
 * signature (EdDSA), expiry, issuer and audience.
 *
 * @param {Object} event - Netlify function event object
 * @returns {Promise<Object>} - { userId, user: { id, email } } on success
 * @throws {Error} - If auth fails
 */
async function verifyAuth(event) {
  const keys = getVerifier()
  if (!keys) {
    console.error('[auth] NEON_AUTH_URL not set')
    throw new Error('Authentication service not configured')
  }

  // Extract Authorization header
  const authHeader = event.headers?.authorization || event.headers?.Authorization
  if (!authHeader) {
    throw new Error('Missing authorization header')
  }

  // Extract Bearer token
  const tokenMatch = authHeader.match(/^Bearer (.+)$/)
  if (!tokenMatch || !tokenMatch[1]) {
    throw new Error('Invalid authorization header format')
  }

  const token = tokenMatch[1]

  try {
    const { payload } = await jwtVerify(token, keys.jwks, {
      algorithms: ['EdDSA'],
      issuer: keys.origin,
      audience: keys.origin
    })

    if (!payload.sub) {
      throw new Error('No user in token')
    }

    return {
      userId: payload.sub,
      user: { id: payload.sub, email: typeof payload.email === 'string' ? payload.email : null }
    }
  } catch (err) {
    console.error('[auth] Auth verification error:', err.message)
    throw new Error('Authentication failed')
  }
}

module.exports = {
  verifyAuth,
  getCorsOrigin,
  ALLOWED_ORIGINS
}
