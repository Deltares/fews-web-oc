import { test, expect, type Page } from '@playwright/test'
import { mockDashboardWebService } from './dashboardMocks'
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
  await expectDrawn(page, options)
}

/** The charts without values are low, the others have their legend and plot */
async function expectDrawn(
  page: Page,
  { charts, empty = [] }: ChartsMock & { charts: number },
) {
  await expect(
    page.locator('.chart-v5:not(.collapsed) .chart-legend'),
  ).toHaveCount(charts - empty.length)
  await expect(page.locator('.chart-v5.collapsed')).toHaveCount(empty.length)
  await expect(
    page.locator('.chart-v5:not(.collapsed) .chart-container svg').first(),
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

async function expectApart(page: Page, count: number) {
  await expect
    .poll(async () => (await getCharts(page)).map(({ under }) => under))
    .toEqual(Array.from({ length: count }, () => 0))
}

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
      await expectApart(page, 6)
      for (const { plot } of await getCharts(page)) {
        expect(plot).toBeGreaterThan(60)
      }
    })
  }
}

test('two charts are not over each other in a low view', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 500 })
  await openCharts(mount, page, { charts: 2, series })
  await expectApart(page, 2)
})

test('two charts in a low window still have its height each', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await openCharts(mount, page, { charts: 2 })
  await expectApart(page, 2)
  await expect
    .poll(async () => (await getCharts(page))[0].plot)
    .toBeGreaterThan(240)
})

for (const { name, width, height, density, column, mock, fontSize } of [
  {
    name: 'in the grid',
    width: 1100,
    height: 700,
    density: 'compact',
    column: false,
    mock: {},
  },
  {
    // With large text a chart is higher than the least height of a column
    name: 'in one column',
    width: 390,
    height: 780,
    density: 'touch',
    column: true,
    mock: {},
    fontSize: '24px',
  },
  {
    name: 'of which one has no values',
    width: 1100,
    height: 700,
    density: 'compact',
    column: false,
    mock: { empty: [0] },
  },
]) {
  test(`two charts of a dashboard panel ${name} are not over each other`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: width + 40, height: height + 40 })
    const charts = { charts: 2, ...mock }
    await mockDashboardWebService(page, { charts })
    await mount('dashboard/DashboardDisplay/Panels', {
      map: true,
      width,
      height,
      density,
    })
    await expectDrawn(page, charts)
    if (fontSize) {
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = size
      }, fontSize)
    }
    await expect(page.locator('.charts-in-column')).toHaveCount(column ? 1 : 0)
    await expectApart(page, 2)
  })
}
