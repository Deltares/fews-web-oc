import { test, expect, type Locator, type Page } from '@playwright/test'

const base = '/topology/early_warning/node'
const chartRenderTimeout = 20000

// The v5 chart does not identify the series of a mark in the DOM, so a legend
// toggle is checked by the number of rendered marks of the toggled type.
const lineMarks = '.chart-container svg [data-mark="line"]'
const markerMarks = '.chart-container svg [data-mark="marker"]'
const barMarks = '.chart-container svg [data-mark="bar-segment"]'

/** The chart with the legend item */
function chartWithLegendItem(page: Page, legendItem: Locator) {
  return page.locator('.chart-v5').filter({ has: legendItem })
}

/** Number of marks that are rendered with a size, i.e. visible */
function countVisible(chart: Locator, selector: string) {
  return chart.locator(selector).evaluateAll(
    (elements) =>
      elements.filter((element) => {
        const { width, height } = element.getBoundingClientRect()
        return width > 0 && height > 0
      }).length,
  )
}

test.describe('Chart Legend Interaction', () => {
  test.describe.configure({ timeout: 30000 })

  test.describe('Line Series Toggle', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(
        `${base}/viewer_coastal_water_levels/viewer_coastal_water_levels_d3d/map/kzn_waterlevel/location/NSRI_Tide_Gauge_level`,
      )
    })

    test('should toggle visibility of a single line series via legend', async ({
      page,
    }) => {
      const legendItem = page.getByRole('button', {
        name: 'Water level [1] Delft3D',
      })
      const chart = chartWithLegendItem(page, legendItem)
      await expect
        .poll(() => countVisible(chart, lineMarks), {
          timeout: chartRenderTimeout,
        })
        .toBeGreaterThan(0)
      const lines = await countVisible(chart, lineMarks)

      await legendItem.click() // Toggle off

      await expect.poll(() => countVisible(chart, lineMarks)).toBe(lines - 1)

      await legendItem.click() // Toggle back on

      await expect.poll(() => countVisible(chart, lineMarks)).toBe(lines)
    })
  })

  test.describe('Line with Markers Series Toggle', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(
        `${base}/viewer_coastal_water_levels/viewer_coastal_water_levels_d3d/map/kzn_waterlevel/location/NSRI_Tide_Gauge_level`,
      )
    })

    test('should toggle visibility of a line with markers series via legend', async ({
      page,
    }) => {
      const legendItem = page.getByRole('button', {
        name: 'Water level (obs)',
      })
      const chart = chartWithLegendItem(page, legendItem)
      await expect
        .poll(() => countVisible(chart, markerMarks), {
          timeout: chartRenderTimeout,
        })
        .toBeGreaterThan(0)
      const lines = await countVisible(chart, lineMarks)
      const markers = await countVisible(chart, markerMarks)

      await legendItem.click() // Toggle off

      await expect.poll(() => countVisible(chart, lineMarks)).toBe(lines - 1)
      await expect.poll(() => countVisible(chart, markerMarks)).toBe(0)

      await legendItem.click() // Toggle back on

      await expect.poll(() => countVisible(chart, lineMarks)).toBe(lines)
      await expect.poll(() => countVisible(chart, markerMarks)).toBe(markers)
    })
  })

  // FIXME: Add test for area series toggle once it is added to the test config
  test.describe.fixme('Area Series Toggle', () => {
    test('should toggle visibility of an area series via legend', () => {})
  })

  test.describe('Bar Series Toggle', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(
        `${base}/viewer_meteorology_rainfall_forecast/viewer_meteorology_rainfall_forecast_saws_1x1/map/saws1/coordinates/-28.781/31.841`,
      )
    })

    test('should toggle visibility of a bar series via legend', async ({
      page,
    }) => {
      const legendItem = page.getByRole('button', {
        name: 'Precipitation [1] Regional NWP',
      })
      const chart = chartWithLegendItem(page, legendItem)
      await expect
        .poll(() => countVisible(chart, barMarks), {
          timeout: chartRenderTimeout,
        })
        .toBeGreaterThan(0)
      const bars = await countVisible(chart, barMarks)

      await legendItem.click() // Toggle off

      await expect.poll(() => countVisible(chart, barMarks)).toBe(0)

      await legendItem.click() // Toggle back on

      await expect.poll(() => countVisible(chart, barMarks)).toBe(bars)
    })
  })
})
