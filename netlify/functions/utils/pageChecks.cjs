// What a landing page is still missing before launch (T-1304).
// Reads the HTML as the server sends it: no JavaScript runs, like most
// link previews. The tokenizer is a single pass on purpose: the page is
// someone else's input, and "match every <meta>" regexes can take forever on
// broken HTML.

const ATTRIBUTE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/y
const SKIP = /[\s/]+/y
const TAG_NAME = /[a-z][a-z0-9-]*/iy

/** Attributes of one tag, starting right after its name. */
function readAttributes(html, start) {
  const attributes = {}
  let i = start
  while (i < html.length && html[i] !== '>') {
    SKIP.lastIndex = i
    if (SKIP.test(html)) {
      i = SKIP.lastIndex
      continue
    }
    ATTRIBUTE.lastIndex = i
    const match = ATTRIBUTE.exec(html)
    if (!match) {
      i++
      continue
    }
    const name = match[1].toLowerCase()
    if (!(name in attributes)) attributes[name] = match[2] ?? match[3] ?? match[4] ?? ''
    i = ATTRIBUTE.lastIndex
  }
  return { attributes, end: i + 1 }
}

/**
 * Split a page into its opening tags and its title.
 * Comments, scripts and styles are skipped.
 * @returns {{ tags: Array<{name: string, attributes: object}>, title: string, scripts: number }}
 */
function parsePage(html) {
  const lower = html.toLowerCase()
  const tags = []
  let title = null
  let scripts = 0
  let i = 0

  while (i < html.length) {
    const open = html.indexOf('<', i)
    if (open === -1) break

    if (html.startsWith('<!--', open)) {
      const end = html.indexOf('-->', open + 4)
      i = end === -1 ? html.length : end + 3
      continue
    }
    TAG_NAME.lastIndex = open + 1
    const found = TAG_NAME.exec(html)
    if (!found) {
      // Closing tag, doctype or a loose "<"
      const end = html.indexOf('>', open + 1)
      i = html[open + 1] === '/' || html[open + 1] === '!' ? (end === -1 ? html.length : end + 1) : open + 1
      continue
    }
    const name = found[0].toLowerCase()
    const { attributes, end } = readAttributes(html, TAG_NAME.lastIndex)
    tags.push({ name, attributes })
    i = end

    if (name === 'script' || name === 'style' || name === 'title' || name === 'noscript' || name === 'template') {
      if (name === 'script') scripts++
      const close = lower.indexOf(`</${name}`, i)
      const contentEnd = close === -1 ? html.length : close
      // The first <title> is the page title (later ones belong to inline SVGs)
      if (name === 'title' && title === null) title = html.slice(i, contentEnd).replace(/\s+/g, ' ').trim()
      i = contentEnd
    }
  }
  return { tags, title: title || '', scripts }
}

// Hosted forms that show up as an iframe or a script instead of an <input>
const FORM_SERVICES = /(list-manage\.com|mailchimp|convertkit|ck\.page|kit\.com|buttondown|beehiiv|substack\.com\/embed|tally\.so|typeform\.com|forms\.gle|docs\.google\.com\/forms|getwaitlist|loops\.so|mailerlite|sendfox|emailoctopus|hsforms|formspree)/i

function hasSignupForm(tags) {
  return tags.some(({ name, attributes }) => {
    if (name === 'input') {
      const type = (attributes.type || 'text').toLowerCase()
      if (type === 'email') return true
      const hint = `${attributes.name} ${attributes.placeholder} ${attributes.autocomplete}`
      return type === 'text' && /e-?mail/i.test(hint)
    }
    if (name === 'iframe') return FORM_SERVICES.test(attributes.src || attributes['data-src'] || '')
    if (name === 'script') return FORM_SERVICES.test(attributes.src || '')
    if (name === 'form') return FORM_SERVICES.test(attributes.action || '')
    return false
  })
}

function metaContent(tags, key) {
  const tag = tags.find(({ name, attributes }) =>
    name === 'meta' && (attributes.name || attributes.property || '').toLowerCase() === key)
  return (tag?.attributes.content || '').trim()
}

/**
 * Run the five checks.
 * @param {string} html
 * @returns {{ missing: object[], passed: object[] }} each item: id, label, detail, taskId
 */
function checkPage(html) {
  const page = parsePage(html)
  const viewport = metaContent(page.tags, 'viewport')

  const checks = [
    {
      id: 'title',
      taskId: 'phase1-1',
      label: 'Page title',
      ok: page.title.length > 0,
      missing: 'Your page has no title. It is the name people see in the browser tab and in search results.'
    },
    {
      id: 'description',
      taskId: 'phase1-1',
      label: 'Description',
      ok: metaContent(page.tags, 'description').length > 0,
      missing: 'There is no meta description: the sentence under your title in search results.'
    },
    {
      id: 'share-image',
      taskId: 'phase1-3',
      label: 'Share image',
      ok: Boolean(metaContent(page.tags, 'og:image')),
      missing: 'There is no og:image tag, so a shared link has no picture of your choosing.'
    },
    {
      id: 'signup',
      taskId: 'phase1-2',
      label: 'Signup form',
      ok: hasSignupForm(page.tags),
      // Forms added by a script are invisible to us, so never claim more than we saw
      missing: page.scripts > 0
        ? 'We found no email signup form in the HTML your server sends. If a script adds your form, we cannot see it, so check that one by eye.'
        : 'We found no email signup form on this page, so interested visitors cannot leave their email address.'
    },
    {
      id: 'phone-view',
      taskId: 'phase1-1',
      label: 'Phone view',
      ok: /width\s*=\s*device-width/i.test(viewport),
      missing: 'There is no "width=device-width" viewport tag, so phones show a shrunken desktop page.'
    }
  ]

  const missing = []
  const passed = []
  for (const { ok, missing: detail, ...check } of checks) {
    if (ok) passed.push(check)
    else missing.push({ ...check, detail })
  }
  return { missing, passed }
}

module.exports = { checkPage, parsePage }
