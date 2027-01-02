import { useHead, useSeoMeta } from '@unhead/vue'

/**
 * Per-route SEO composable wrapping @unhead/vue.
 * Call inside a component's <script setup> or setup() to set page-level meta.
 *
 * @param {object} options
 * @param {string} options.title       - Page title (appended with "| LaunchPilot")
 * @param {string} options.description - Meta description
 * @param {string} [options.path]      - Route path for canonical URL (e.g. '/pricing')
 * @param {string} [options.image]     - Absolute OG image URL (falls back to og-image.png)
 */
export function useSeo({ title, description, path, image }) {
  const baseUrl = 'https://launchpilot.dizid.com'
  const fullUrl = `${baseUrl}${path || '/'}`
  const fullImage = image || `${baseUrl}/og-image.png`

  // Same text as the prerendered tags in scripts/generate-static-pages.mjs
  const fullTitle = `${title} | LaunchPilot`

  useHead({
    title: fullTitle,
    link: [{ rel: 'canonical', href: fullUrl }]
  })

  useSeoMeta({
    ogTitle: fullTitle,
    ogDescription: description,
    ogUrl: fullUrl,
    ogImage: fullImage,
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: 'summary_large_image',
    twitterTitle: fullTitle,
    twitterDescription: description,
    twitterImage: fullImage
  })
}
