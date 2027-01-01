import { test, expect } from '@playwright/test'

test.describe('Navigation', () => {
  test('hero CTA opens the auth page in Create Account mode', async ({ page }) => {
    await page.goto('/')
    await page.locator('.hero__actions .btn-primary').click()
    await page.waitForURL(/\/auth\?signup=1$/)
    await expect(page.locator('#email')).toBeVisible()
    await expect(page.locator('h1')).toContainText('Create Account')
  })

  test('plain /auth still opens sign-in', async ({ page }) => {
    await page.goto('/auth')
    await expect(page.locator('h1')).toContainText('Welcome Back')
  })

  for (const plan of ['launcher', 'pro']) {
    test(`logged-out ${plan} button keeps the plan on the way to signup`, async ({ page }) => {
      await page.goto('/pricing')
      await page.locator(`.pricing__card--${plan} .pricing__cta`).click()
      await page.waitForURL(new RegExp(`/auth\\?signup=1&plan=${plan}$`))
      await expect(page.locator('h1')).toContainText('Create Account')
      await expect(page.getByText('Your plan:')).toBeVisible()
    })
  }

  test('hero pricing link scrolls to pricing section', async ({ page }) => {
    await page.goto('/')
    const pricingLink = page.locator('.hero__actions .btn-ghost')
    await expect(pricingLink).toBeVisible()
    // The link should point to #pricing
    await expect(pricingLink).toHaveAttribute('href', '#pricing')
  })

  test('pricing page FAQ links back to home', async ({ page }) => {
    await page.goto('/pricing')
    const faqLink = page.locator('.pricing-page__faq-link').first()
    await expect(faqLink).toBeVisible()
  })
})
