import { expect, test } from '@playwright/test'

test.describe('Page metadata', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/FewsWebServices/**', (route) =>
      route.fulfill({
        status: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
      }),
    )
  })

  // The start page without a topology is About, so the title starts with that
  test('applies the configured title and favicon during startup', async ({
    page,
  }) => {
    await page.route('**/weboc/config?documentFormat=PI_JSON', (route) =>
      route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: {
          general: {
            title: 'Configured Web OC title',
            icons: { favicon: 'configured-favicon.svg' },
          },
          components: [],
        },
      }),
    )

    await page.goto('/')

    await expect(page).toHaveTitle('About – Configured Web OC title')
    await expect(page.locator("link[rel='icon']")).toHaveAttribute(
      'href',
      /\/resources\/static\/configured-favicon\.svg$/,
    )
  })

  test('has the name of the app and the default favicon when not configured', async ({
    page,
  }) => {
    await page.route('**/weboc/config?documentFormat=PI_JSON', (route) =>
      route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: { general: {}, components: [] },
      }),
    )

    await page.goto('/')
    await expect(page.locator('body > #app[data-v-app]')).not.toBeEmpty()

    // The VITE_APP_NAME of the E2E tests, like the login page
    await expect(page).toHaveTitle('About – WebOC E2E Tests')
    await expect(page.locator("link[rel='icon']")).toHaveAttribute(
      'href',
      '/images/favicon.ico',
    )
  })

  for (const path of ['/', '/login']) {
    test(`uses a unique app ID for ${path}`, async ({ page }) => {
      await page.route('**/weboc/config?documentFormat=PI_JSON', (route) =>
        route.fulfill({
          headers: { 'Access-Control-Allow-Origin': '*' },
          json: { general: {}, components: [] },
        }),
      )

      await page.goto(path)
      await expect(page.locator('.weboc-layout')).toBeVisible()
      await expect(page.locator('#app')).toHaveCount(1)
      await expect(page.locator('#app')).toHaveAttribute('data-v-app', '')
    })
  }
})
