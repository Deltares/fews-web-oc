import { test, expect, type Page } from '@playwright/test'
import { mockCharts, NOW, type ChartsMock } from './lowWindowMocks'

/** Legends of one and of more rows, which take turns */
const series = [2, 14, 2, 8, 2, 20]

async function openCharts(
  mount: (story: string, props: object) => Promise<unknown>,
  page: Page,
  options: ChartsMock & { charts: number },
) {
  await page.clock.install({ time: NOW })
  await mockCharts(page, options)
  await mount('layouts/DefaultLayout/Page', {
    start: '/topology/t/node/inland/real-series',
  })
  await expect(page.locator('.chart-v5 .chart-legend')).toHaveCount(
    options.charts,
  )
  await expect(
    page.locator('.chart-v5 .chart-container svg').first(),
  ).toBeVisible()
}

/** How far each chart is drawn under the next one, and its plot is high */
const getCharts = (page: Page) =>
  page.evaluate(() => {
    const charts = [...document.querySelectorAll('.chart-v5')]
    return charts.map((chart, index) => {
      // What does not fit in a chart is drawn outside it
      const bottom = Math.max(
        ...[...chart.children].map(
          (child) => child.getBoundingClientRect().bottom,
        ),
      )
      const next = charts[index + 1]?.getBoundingClientRect().top ?? bottom
      const plot = chart.querySelector('.chart-container')!
      return {
        under: Math.max(0, Math.round(bottom - next)),
        plot: Math.round(plot.getBoundingClientRect().height),
      }
    })
  })

for (const [width, height] of [
  [390, 844],
  [1280, 800],
]) {
  for (const [name, plotWeights] of [
    ['', []],
    [' of unequal weights', [1, 3, 1, 2, 1, 1]],
  ] as const) {
    test(`six charts${name} are not over each other at ${width}x${height}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await openCharts(mount, page, {
        charts: 6,
        series,
        plotWeights: [...plotWeights],
      })
      await expect
        .poll(async () => (await getCharts(page)).map(({ under }) => under))
        .toEqual([0, 0, 0, 0, 0, 0])
      for (const { plot } of await getCharts(page)) {
        expect(plot).toBeGreaterThan(60)
      }
    })
  }
}

test('a chart gets lower again with the window', async ({ mount, page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 })
  await openCharts(mount, page, { charts: 2 })
  const first = async () => (await getCharts(page))[0].plot
  await expect.poll(first).toBeGreaterThan(300)
  await page.setViewportSize({ width: 1280, height: 640 })
  await expect.poll(first).toBeLessThan(240)
  const scrolled = await page
    .locator(':has(> .chart-v5)')
    .evaluate((element) => element.scrollHeight - element.clientHeight)
  expect(scrolled).toBe(0)
})

test('a chart is not higher than a box of a fixed height', async ({
  mount,
}) => {
  const component = await mount('charts/v5/ChartRuns/Runs', { height: '380px' })
  await expect(component.locator('[data-legend-entry]')).toHaveCount(6)
  await expect
    .poll(
      async () => (await component.locator('.chart-v5').boundingBox())!.height,
    )
    .toBe(380)
})
