import { test, expect } from '@playwright/test'

const base = '/topology/early_warning/node'

test.describe('Thresholds displayed in graph', () => {
  test('should display the thresholds correctly', async ({ page }) => {
    await page.goto(
      `${base}/viewer_rivers_level_stations/viewer_rivers_level_stations_forecast/map/waterdepth_sfincs_inland/location/Umgeni_Mouth_level`,
    )
    // Verify three thresholds are displayed in the graph
    for (const name of ['Alert', 'Watch', 'Warning']) {
      // The name with the value
      const label = page
        .locator('[data-rule-label]')
        .filter({ hasText: new RegExp(`^${name} -?\\d+(\\.\\d+)?$`) })
      await expect(label).toBeVisible()
    }
    await expect(
      page.locator('.chart-container [data-mark="rule"]:not([display="none"])'),
    ).toHaveCount(3)
    await expect(
      page
        .locator('.chart-legend button[data-legend-entry]')
        .filter({ hasText: /^\s*Thresholds\s*$/ }),
    ).toBeVisible()
  })
})
