import { test, expect, type Page } from '@playwright/test'
import { createChartAnswers, mockCharts, NOW } from './lowWindowMocks'

/** Where each chart and its plot are, in each frame in which that changed */
function watchCharts(page: Page) {
  return page.evaluate(() => {
    const places: string[] = []
    Object.assign(globalThis, { places })
    const look = () => {
      const place = [...document.querySelectorAll('.chart-v5')].map((chart) => {
        const plot = chart.querySelector('.chart-container')!
        return [chart, plot].flatMap((element) => {
          const { top, bottom } = element.getBoundingClientRect()
          return [Math.round(top), Math.round(bottom)]
        })
      })
      const text = JSON.stringify(place)
      if (places.at(-1) !== text) places.push(text)
      // After the frame is laid out
      requestAnimationFrame(() => setTimeout(look))
    }
    look()
  })
}
const getPlaces = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { places: string[] }).places)

for (const { width, height, series, slowness = 1 } of [
  { width: 1280, height: 800, series: [2, 14, 2, 8, 2, 20] },
  { width: 1280, height: 800, series: [2, 14, 2, 8, 2, 20], slowness: 4 },
  { width: 1280, height: 800, series: [2, 2, 2] },
  { width: 390, height: 844, series: [2, 14, 1, 3, 2, 20] },
]) {
  test(`${series.length} charts do not move when their series come at ${width}x${height}${slowness > 1 ? ', slow device' : ''}`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.clock.install({ time: NOW })
    await mockCharts(page, { charts: series.length, series })
    let answer = () => {}
    const answered = new Promise<void>((resolve) => (answer = resolve))
    let count = 0
    await page.route('**/timeseries?**', async (route) => {
      const delay = (count++ % 5) * 50
      await answered
      await new Promise((resolve) => setTimeout(resolve, delay))
      await route.fallback()
    })
    await mount('layouts/DefaultLayout/Page', {
      start: '/topology/t/node/inland/real-series',
    })
    await expect(page.locator('.chart-v5 .chart-container svg')).toHaveCount(
      series.length,
    )
    const legends = page.locator('.chart-v5 .chart-legend')
    await expect(legends.and(page.locator(':visible'))).toHaveCount(0)
    const rooms = page.locator('[data-legend-room]')
    await expect
      .poll(() =>
        rooms.evaluateAll(
          (all) => all.filter((room) => room.clientHeight > 20).length,
        ),
      )
      .toBe(series.length)
    // A slow device draws the plots later than the series are there
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate', { rate: slowness })
    await watchCharts(page)

    answer()
    await expect(rooms).toHaveCount(0, { timeout: 15_000 })
    await expect(legends).toHaveCount(series.length)
    await expect(legends.getByRole('toolbar')).toHaveCount(series.length)
    expect(await getPlaces(page)).toHaveLength(1)
  })
}

for (const { what, change } of [
  { what: 'is not there', change: () => [] },
  {
    what: 'has no values',
    change: ([one]: object[]) => [{ ...one, events: [] }],
  },
]) {
  test(`no room is kept for a series that ${what}`, async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.clock.install({ time: NOW })
    await mockCharts(page, { charts: 2, series: [14, 2] })
    const answerOf = createChartAnswers({ charts: 2, series: [14, 2] })
    // Two of the 14 are left, which need one row less
    await page.route(/timeSeriesIds=0\.\w+\.[1-6]/, async (route) => {
      const answer = answerOf(new URL(route.request().url())) as {
        timeSeries: object[]
      }
      const timeSeries = change(answer.timeSeries)
      await route.fulfill({ json: { ...answer, timeSeries } })
    })
    await mount('layouts/DefaultLayout/Page', {
      start: '/topology/t/node/inland/real-series',
    })
    // A plot that moves later moves under the pointer
    const wait = await page.evaluate(async () => {
      const until = async (isDone: () => boolean) => {
        while (!isDone()) await new Promise(requestAnimationFrame)
        return performance.now()
      }
      const count = (selector: string) =>
        document.querySelectorAll(`.chart-v5 ${selector}`).length
      const start = await until(() => count('.chart-legend') === 2)
      return (await until(() => count('[data-legend-room]') === 0)) - start
    })
    expect(wait).toBeLessThan(700)
  })
}
