// netlify/functions/claude-proxy.cjs
// Netlify serverless function to proxy requests to Anthropic Claude API
// Handles authentication, quota enforcement, and usage tracking (Neon Postgres via utils/db.cjs)

const db = require('./utils/db.cjs')
const { verifyAuth, getCorsOrigin } = require('./utils/auth.cjs')
const { reserveAiCall, releaseAiCall } = require('./utils/aiQuota.cjs')

/**
 * Messages this app sends: plain text from the user or the assistant. Anything
 * else is refused, because image and document blocks can point to a URL whose
 * tokens the input size limit below doesn't see.
 */
function isTextMessage(msg) {
  return (msg?.role === 'user' || msg?.role === 'assistant') &&
    typeof msg.content === 'string' && msg.content.length > 0
}

/** The task id for the usage row; never a reason not to count a call. */
function cleanTaskId(taskId) {
  const id = String(taskId ?? '')
  return /^[\w-]{1,64}$/.test(id) ? id : 'unknown'
}

exports.handler = async (event) => {
  console.log('[claude-proxy] Function invoked at:', new Date().toISOString())
  console.log('[claude-proxy] HTTP Method:', event.httpMethod)

  // Handle CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': getCorsOrigin(event),
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      },
      body: ''
    }
  }

  if (event.httpMethod !== 'POST') {
    console.error('[claude-proxy] Invalid HTTP method:', event.httpMethod)
    return {
      statusCode: 405,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
      body: JSON.stringify({ error: 'Method Not Allowed' })
    }
  }

  try {
    // Verify authentication
    let verifiedUserId
    try {
      const auth = await verifyAuth(event)
      verifiedUserId = auth.userId
      console.log('[claude-proxy] Request authenticated')
    } catch (authError) {
      console.error('[claude-proxy] Auth failed:', authError.message)
      return {
        statusCode: 401,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Unauthorized', details: authError.message })
      }
    }

    // Parse request body
    if (!event.body) {
      console.error('[claude-proxy] Request body is empty or undefined')
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Request body is empty' })
      }
    }

    let requestBody
    try {
      requestBody = JSON.parse(event.body)
    } catch (parseError) {
      console.error('[claude-proxy] Failed to parse request body')
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Invalid request body format' })
      }
    }

    // Extract fields — use verified userId instead of client-supplied
    let { messages, temperature, max_tokens, taskId } = requestBody
    const userId = verifiedUserId

    // Validate messages array
    if (!Array.isArray(messages) || messages.length === 0 || !messages.every(isTextMessage)) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Missing or invalid required field: messages' })
      }
    }

    // Cap total input length to prevent oversized/abusive prompts driving up cost
    // (max_tokens below only clamps OUTPUT - this guards INPUT size)
    const MAX_INPUT_CHARS = 100000 // ~25k tokens, generous for this app's use case
    const totalInputChars = messages.reduce((sum, msg) => sum + msg.content.length, 0)
    if (totalInputChars > MAX_INPUT_CHARS) {
      console.error('[claude-proxy] Input too large:', totalInputChars, 'chars (max', MAX_INPUT_CHARS, ')')
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Input too large', maxChars: MAX_INPUT_CHARS, receivedChars: totalInputChars })
      }
    }

    // Clamp temperature and max_tokens to safe ranges
    temperature = Math.max(0, Math.min(1, temperature || 0.7))
    max_tokens = Math.max(1, Math.min(4096, max_tokens || 1500))

    // Check for API key
    if (!process.env.ANTHROPIC_API_KEY) {
      console.error('[claude-proxy] ANTHROPIC_API_KEY environment variable is missing')
      return {
        statusCode: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Server configuration error: Missing API key' })
      }
    }

    // Haiku 4.5: $1/$5 per 1M tokens (~3x cheaper than Sonnet 4.6)
    const model = 'claude-haiku-4-5'

    // Check the quota and count this call before calling Claude API: per-user
    // monthly limit + daily ceiling for all users, fails closed
    // (utils/aiQuota.cjs, T-0651, T-1196)
    const quota = await reserveAiCall(db, { userId, taskId: cleanTaskId(taskId), model })
    if (!quota.allowed) {
      return {
        statusCode: quota.status,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify(quota.body)
      }
    }

    console.log('[claude-proxy] Forwarding request to Claude API with model:', model)
    console.log('[claude-proxy] Request has', messages.length, 'message(s)')

    // Forward request to Anthropic Claude API with timeout
    const controller = new AbortController()
    const timeoutId = setTimeout(() => {
      console.error('[claude-proxy] Aborting request due to timeout')
      controller.abort()
    }, 60000) // 60 second timeout

    let claudeResponse
    try {
      console.log('[claude-proxy] Making fetch request to Claude API...')
      const startTime = Date.now()

      claudeResponse = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          messages: messages.map(({ role, content }) => ({ role, content })),
          temperature,
          max_tokens
        }),
        signal: controller.signal
      })

      const elapsed = Date.now() - startTime
      console.log('[claude-proxy] Claude API responded in', elapsed, 'ms with status:', claudeResponse.status)
      clearTimeout(timeoutId)
    } catch (fetchError) {
      clearTimeout(timeoutId)
      if (fetchError.name === 'AbortError') {
        console.error('[claude-proxy] Claude API request timed out')
        return {
          statusCode: 504,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
          body: JSON.stringify({ error: 'Claude API request timed out' })
        }
      }
      console.error('[claude-proxy] Failed to connect to Claude API:', fetchError.message)
      await releaseAiCall(db, quota.usageId)
      return {
        statusCode: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Failed to connect to Claude API' })
      }
    }

    if (!claudeResponse.ok) {
      const errorText = await claudeResponse.text()
      console.error('[claude-proxy] Claude API error:', claudeResponse.status, errorText)
      await releaseAiCall(db, quota.usageId)
      return {
        statusCode: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({
          error: `Claude API error: ${claudeResponse.status}`
        })
      }
    }

    // Parse and validate response
    let responseData
    try {
      responseData = await claudeResponse.json()
    } catch (parseError) {
      console.error('[claude-proxy] Failed to parse Claude API response')
      return {
        statusCode: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Invalid response format from Claude API' })
      }
    }

    // Validate Claude Messages API response structure
    // Claude returns: { id, type, role, content: [{ type: 'text', text: '...' }], ... }
    if (!responseData.content || !Array.isArray(responseData.content) || responseData.content.length === 0) {
      console.error('[claude-proxy] Invalid Claude API response structure')
      return {
        statusCode: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'Invalid response structure from Claude API' })
      }
    }

    const textBlock = responseData.content.find(block => block.type === 'text')
    if (!textBlock || !textBlock.text) {
      console.error('[claude-proxy] Missing text content in response')
      return {
        statusCode: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
        body: JSON.stringify({ error: 'No text content in Claude API response' })
      }
    }

    console.log('[claude-proxy] Successfully received response from Claude API')

    // The call is already counted; a failure here only loses the token numbers
    try {
      await db.setAiUsageTokens(quota.usageId, {
        tokensInput: responseData.usage?.input_tokens ?? Math.ceil(totalInputChars / 4),
        tokensOutput: responseData.usage?.output_tokens ?? Math.ceil(textBlock.text.length / 4)
      })
    } catch (err) {
      console.error('[claude-proxy] Failed to store token numbers:', err.message)
    }

    // Return the Claude response (content array format)
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': getCorsOrigin(event),
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      },
      body: JSON.stringify(responseData)
    }
  } catch (error) {
    console.error('[claude-proxy] Unexpected error:', error.message)
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': getCorsOrigin(event) },
      body: JSON.stringify({ error: 'Failed to process request' })
    }
  }
}
