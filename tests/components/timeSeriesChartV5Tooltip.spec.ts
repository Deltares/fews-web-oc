import { expect, test, type Locator, type Page } from '@playwright/test'

const story = 'charts/v5/TimeSeriesChartV5/NowAndEnded'
const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 20)
const END = Date.UTC(2026, 11, 27, 18)
const T0 = Date.UTC(2026, 11, 24, 1)

const tooltipOf = (page: Page) => page.locator('.fews-chart-tooltip').first()

/** Points at a time in the plot */
async function pointAt(component: Locator, page: Page, time: number) {
  const plot = component.locator(
    '.chart-container > svg > rect:not([data-layer])',
  )
  await expect(plot).toBeVisible()
  const box = (await plot.boundingBox())!
  const x = box.x + (box.width * (time - START)) / (END - START)
  await page.mouse.move(x, box.y + box.height / 2)
}

test('the tooltip never shows an old value as the current one', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { withGapSeries: true })
  await pointAt(component, page, T0 + 20 * HOUR + 600_000)
  const tooltip = tooltipOf(page)

  await expect(tooltip.locator('[data-tooltip-header]')).toHaveText(
    /^24 Dec 2026, 2[01]:\d\d$/,
  )
  const row = (name: string) =>
    tooltip.locator('[data-tooltip-entry]').filter({ hasText: name })
  for (const name of ['North Pier [1] Forecast', 'South Pier [1] Forecast']) {
    // The value, its unit and the time it is of
    await expect(row(name)).toHaveText(/-?\d\.\d+ m · 24 Dec, 2[12]:00$/)
  }
  for (const name of ['North Pier [1] Hindcast', 'South Pier [1] Hindcast']) {
    await expect(row(name)).toHaveText(/ended 24 Dec, 01:00$/)
    await expect(row(name)).not.toContainText(' m')
  }
  await expect(row('Harbour Gauge')).toHaveText(/no value$/)

  // Names have the text colour, a series without a value is muted
  const color = (name: string) =>
    row(name).evaluate((element) => getComputedStyle(element).color)
  expect(await color('North Pier [1] Forecast')).toBe(
    await color('South Pier [1] Forecast'),
  )
  expect(await color('North Pier [1] Hindcast')).not.toBe(
    await color('North Pier [1] Forecast'),
  )
})

test('the tooltip has German texts', async ({ mount, page }) => {
  const component = await mount(story, { withGapSeries: true, locale: 'de' })
  await pointAt(component, page, T0 + 20 * HOUR)
  await expect(tooltipOf(page)).toContainText('beendet 24. Dez., 01:00')
  await expect(tooltipOf(page)).toContainText('kein Wert')
})

test('a chart of values against values has no time in its tooltip', async ({
  mount,
  page,
}) => {
  const component = await mount('charts/v5/TimeSeriesChartV5/ValueAxis')
  const plot = component.locator(
    '.chart-container > svg > rect:not([data-layer])',
  )
  await plot.hover({ force: true, timeout: 5000 })
  await expect(tooltipOf(page)).toBeVisible()
  await expect(tooltipOf(page)).not.toContainText('1970')
})

test('many series without a value are one line, not a row each', async ({
  mount,
  page,
}) => {
  const component = await mount('charts/v5/TimeSeriesChartV5/ManyWithoutValue')
  const tooltip = tooltipOf(page)
  const header = tooltip.locator('[data-tooltip-header]')
  const rows = tooltip.locator('[data-tooltip-entry]')
  const plot = component.locator(
    '.chart-container > svg > rect:not([data-layer])',
  )
  await expect(plot).toBeVisible()
  const box = (await plot.boundingBox())!
  const pointAtHour = (hour: number) =>
    page.mouse.move(box.x + (box.width * hour) / 48, box.y + 20)

  // 2 series have a value and 1 ended; 20 others never have one
  await pointAtHour(12)
  await expect(rows).toHaveCount(3)
  await expect(rows.last()).toHaveText(/Ended.*ended 1 Dec, 06:00$/)
  await expect(header).toHaveText(
    '1 Dec 2026, 12:00 20 other series without a value',
  )
  const lines = await header.evaluate(
    (element) =>
      element.clientHeight /
      Number.parseFloat(getComputedStyle(element).lineHeight),
  )
  expect(Math.floor(lines)).toBe(2)
  await expect(tooltip).toHaveAccessibleName(/20 other series without a value/)
  if (process.env.CHART_THRESHOLD_SHOTS) {
    await page.screenshot({
      path: `${process.env.CHART_THRESHOLD_SHOTS}/tooltip-many.png`,
    })
  }

  // Of those that have ended few have values
  await pointAtHour(44)
  await expect(rows).toHaveCount(3)
  await expect(rows.filter({ hasText: 'ended' })).toHaveCount(3)
})
