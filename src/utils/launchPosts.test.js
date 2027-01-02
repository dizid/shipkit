import { describe, it, expect } from 'vitest'
import {
  buildLaunchPosts, shorten, xLength, VARIANT_COUNT,
  X_LIMIT, PH_TAGLINE_LIMIT, HN_TITLE_LIMIT, REDDIT_TITLE_LIMIT
} from './launchPosts'

const input = {
  name: 'Tally Bee',
  what: 'Tally Bee turns your receipts into a tax-ready spreadsheet',
  audience: 'freelancers',
  why: 'I lost a weekend every quarter typing receipts by hand',
  price: 'Free for 20 receipts a month',
  link: 'https://example.com/tally-bee'
}

const textOf = (posts, platform, field) =>
  posts.find((p) => p.id === platform).fields.find((f) => f.id === field).text

describe('buildLaunchPosts', () => {
  it('keeps every limited field within its limit, also with very long input', () => {
    const long = 'really useful word '.repeat(40)
    const inputs = [input, { ...input, name: 'N'.repeat(40), what: long, audience: long.slice(0, 80), why: long, price: long.slice(0, 80) }]
    for (const data of inputs) {
      for (let v = 0; v < VARIANT_COUNT; v += 1) {
        const posts = buildLaunchPosts(data, v)
        const x = textOf(posts, 'x', 'post')
        expect(xLength(x, data.link)).toBeLessThanOrEqual(X_LIMIT)
        expect(x).toContain(data.link)
        expect(textOf(posts, 'producthunt', 'tagline').length).toBeLessThanOrEqual(PH_TAGLINE_LIMIT)
        expect(textOf(posts, 'hackernews', 'title').length).toBeLessThanOrEqual(HN_TITLE_LIMIT)
        expect(textOf(posts, 'reddit', 'title').length).toBeLessThanOrEqual(REDDIT_TITLE_LIMIT)
      }
    }
  })

  it('leaves no gaps or "undefined" when the optional fields are empty', () => {
    const posts = buildLaunchPosts({ ...input, why: '', price: '' })
    for (const post of posts) {
      for (const field of post.fields) {
        expect(field.text).not.toMatch(/undefined|Price:|Pricing:|Why I built|\n{3,}/)
      }
    }
    expect(textOf(posts, 'hackernews', 'text')).toContain('I built Tally Bee')
    expect(textOf(posts, 'hackernews', 'text')).not.toContain('So I built')
  })

  it('does not print the product name twice', () => {
    const posts = buildLaunchPosts(input)
    expect(textOf(posts, 'hackernews', 'title')).toMatch(/^Show HN: Tally Bee – turns your receipts/)
    expect(textOf(posts, 'reddit', 'body')).not.toContain('Tally Bee: Tally Bee')
  })

  it('gives another wording per variant', () => {
    const first = textOf(buildLaunchPosts(input, 0), 'x', 'post')
    expect(textOf(buildLaunchPosts(input, 1), 'x', 'post')).not.toBe(first)
    expect(textOf(buildLaunchPosts(input, VARIANT_COUNT), 'x', 'post')).toBe(first)
  })
})

describe('shorten', () => {
  it('cuts at a word boundary', () => {
    expect(shorten('one two three four', 12)).toBe('one two…')
  })
})
