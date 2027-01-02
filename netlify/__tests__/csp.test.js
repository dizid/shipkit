// @vitest-environment node
// T-1196: the browser blocks an inline script whose hash is not in the policy,
// so a changed Google tag in index.html would silently stop the analytics.
import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')

describe('Content-Security-Policy', () => {
  it('allows every inline script in index.html', () => {
    const scripts = [...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)]
    expect(scripts.length).toBeGreaterThan(0)
    for (const [, code] of scripts) {
      const hash = createHash('sha256').update(code).digest('base64')
      expect(read('netlify.toml')).toContain(`'sha256-${hash}'`)
    }
  })
})
