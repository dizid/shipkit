/**
 * Free launch post generator: fill-in templates for the places indie developers
 * launch. Pure functions, no AI call, no network: costs nothing per visitor.
 */

export const X_LIMIT = 280
export const X_URL_LENGTH = 23 // X counts every link as 23 characters
export const PH_TAGLINE_LIMIT = 60
export const HN_TITLE_LIMIT = 80
export const REDDIT_TITLE_LIMIT = 300
export const VARIANT_COUNT = 3

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()
const noEndMark = (text) => text.replace(/[.!?;:,\s]+$/, '')
const sentence = (text) => (!text || /[.!?]$/.test(text) ? text : `${text}.`)

/** Cut at a word boundary so the result (with "…") fits in `limit`. */
export function shorten(text, limit) {
  if (text.length <= limit) return text
  const cut = text.slice(0, limit - 1)
  const lastSpace = cut.lastIndexOf(' ')
  return `${noEndMark(lastSpace > 0 ? cut.slice(0, lastSpace) : cut)}…`
}

/** Length as X counts it: a link is always 23 characters. */
export function xLength(text, link) {
  return link && text.includes(link) ? text.length - link.length + X_URL_LENGTH : text.length
}

// '' is a blank line; runs of blank lines (from empty optional fields) collapse
const lines = (...parts) =>
  parts.join('\n').replace(/\n{3,}/g, '\n\n').trim()

function fitX(parts, link) {
  // Drop the least important optional parts until the post fits
  let kept = parts.filter((part) => part.text)
  const join = () => kept.map((part) => part.text).join('\n\n')
  while (xLength(join(), link) > X_LIMIT) {
    const droppable = kept.filter((part) => part.drop)
    if (!droppable.length) break
    const first = droppable.reduce((a, b) => (b.drop < a.drop ? b : a))
    kept = kept.filter((part) => part !== first)
  }
  // Still too long: shorten the description, never the link
  const description = kept.find((part) => part.shortenable)
  const over = xLength(join(), link) - X_LIMIT
  if (over > 0 && description) {
    description.text = shorten(description.text, Math.max(20, description.text.length - over))
  }
  return join()
}

/**
 * @param {object} input name, what, audience, link (required); why, price (optional)
 * @param {number} variant 0..VARIANT_COUNT-1, another wording of the same facts
 * @returns {{id: string, platform: string, tip: string, fields: {id: string, label: string, text: string, limit?: number}[]}[]}
 */
export function buildLaunchPosts(input, variant = 0) {
  const name = clean(input.name)
  const what = sentence(clean(input.what))
  const audience = noEndMark(clean(input.audience))
  const why = sentence(clean(input.why))
  const price = sentence(clean(input.price))
  const link = clean(input.link)
  const v = ((variant % VARIANT_COUNT) + VARIANT_COUNT) % VARIANT_COUNT
  const pick = (options) => options[v]

  const forAudience = `${name} for ${audience}`
  // "Tally Bee turns receipts..." already says the name: do not print it twice
  const startsWithName = what.toLowerCase().startsWith(`${name.toLowerCase()} `)
  const whatAfterName = startsWithName ? what.slice(name.length + 1) : what
  const nameAndWhat = startsWithName ? what : `${name}: ${what}`
  const tagline = noEndMark(what).length <= PH_TAGLINE_LIMIT
    ? noEndMark(what)
    : shorten(forAudience, PH_TAGLINE_LIMIT)

  const xPost = fitX([
    { text: pick([`I just launched ${name} 🚀`, `${name} is live today.`, `New: ${name}, made for ${audience}.`]) },
    { text: what, shortenable: true },
    { text: why, drop: 1 },
    { text: v === 2 ? '' : `Made for ${audience}.`, drop: 3 },
    { text: price, drop: 2 },
    { text: link }
  ], link)

  return [
    {
      id: 'x',
      platform: 'X (Twitter)',
      tip: 'Post it, then reply to everyone who answers in the first hour.',
      fields: [{ id: 'post', label: 'Post', text: xPost, limit: X_LIMIT }]
    },
    {
      id: 'producthunt',
      platform: 'Product Hunt',
      tip: 'Add the first comment right after you go live. Ask for feedback, not for upvotes.',
      fields: [
        { id: 'tagline', label: 'Tagline', text: tagline, limit: PH_TAGLINE_LIMIT },
        {
          id: 'comment',
          label: 'First comment',
          text: lines(
            pick(['Hi Product Hunt! 👋', 'Hello everyone!', 'Hey hunters 👋']),
            '',
            `I made ${name} for ${audience}. ${what}`,
            '',
            why && `Why I built it: ${why}`,
            price && `Price: ${price}`,
            '',
            pick([
              'What is missing for you? I read every comment.',
              'Try it and tell me the first thing that confused you.',
              'If you do this today, how? I would love to learn.'
            ]),
            '',
            link
          )
        }
      ]
    },
    {
      id: 'hackernews',
      platform: 'Hacker News (Show HN)',
      tip: 'Keep it plain: no emoji, no sales words. The product should work without sign-up if it can.',
      fields: [
        { id: 'title', label: 'Title', text: shorten(`Show HN: ${name} – ${noEndMark(whatAfterName)}`, HN_TITLE_LIMIT), limit: HN_TITLE_LIMIT },
        {
          id: 'text',
          label: 'Text',
          text: lines(
            pick(['Hi HN,', 'Hello HN,', 'Hi all,']),
            '',
            why,
            `${why ? 'So I' : 'I'} built ${name}, for ${audience}. ${what}`,
            price && `Pricing: ${price}`,
            '',
            link,
            '',
            'Happy to answer questions. Honest criticism is very welcome.'
          )
        }
      ]
    },
    {
      id: 'reddit',
      platform: 'Reddit',
      tip: 'Read the subreddit rules first: many only allow self-promotion in a weekly thread.',
      fields: [
        {
          id: 'title',
          label: 'Title',
          text: shorten(pick([
            `I built ${name} for ${audience}. Feedback welcome`,
            `${forAudience}: what would you change?`,
            `I made a small tool for ${audience} and would like honest feedback`
          ]), REDDIT_TITLE_LIMIT),
          limit: REDDIT_TITLE_LIMIT
        },
        {
          id: 'body',
          label: 'Post',
          text: lines(
            why,
            nameAndWhat,
            price && `Price: ${price}`,
            '',
            link,
            '',
            'I made this myself. What works, what does not, and what would stop you using it?'
          )
        }
      ]
    },
    {
      id: 'linkedin',
      platform: 'LinkedIn',
      tip: 'The first two lines show before "see more". Add a screenshot.',
      fields: [
        {
          id: 'post',
          label: 'Post',
          text: lines(
            pick([`Today I am launching ${name}.`, `I made something for ${audience}.`, `${name} is ready to try.`]),
            '',
            why,
            what,
            price,
            '',
            `Do you know ${audience} who could use this? A share would help a lot.`,
            '',
            link
          )
        }
      ]
    }
  ]
}
