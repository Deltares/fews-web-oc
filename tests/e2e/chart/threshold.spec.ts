import { test, expect } from '@playwright/test'

const base = '/topology/early_warning/node'

test.describe('Thresholds displayed in graph', () => {
  test('should display the thresholds correctly', async ({ page }) => {
    // The v5 chart draws the lines without their labels, which this test looks
    // for. Remove this once it has them:
    // https://github.com/Deltares/fews-web-oc/issues/2542
    test.fail(true, 'v5 charts have no labels at the thresholds (#2542)')
    await page.goto(
      `${base}/viewer_rivers_level_stations/viewer_rivers_level_stations_forecast/map/waterdepth_sfincs_inland/location/Umgeni_Mouth_level`,
    )
    // Verify three thresholds are displayed in the graph
    const alertGroup = page.locator('g').filter({ hasText: /^Alert$/ })
    await expect(alertGroup).toBeVisible()
    const watch = page.locator('g').filter({ hasText: /^Watch$/ })
    await expect(watch).toBeVisible()
    const warning = page.locator('g').filter({ hasText: /^Warning$/ })
    await expect(warning).toBeVisible()
  })
})
