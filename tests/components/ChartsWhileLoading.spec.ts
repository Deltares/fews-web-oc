import { test, expect, type Page, type Route } from '@playwright/test'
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

test('a chart without values does not make the ones below jump back', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.clock.install({ time: NOW })
  await mockCharts(page, { charts: 3, series: [14, 2, 2], empty: [0] })
  let answer = () => {}
  const answered = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/timeseries?**', async (route) => {
    await answered
    await route.fallback()
  })
  await mount('layouts/DefaultLayout/Page', {
    start: '/topology/t/node/inland/real-series',
  })
  await expect(page.locator('[data-legend-room]')).toHaveCount(3)
  await watchCharts(page)
  answer()
  await expect(page.locator('.chart-v5.collapsed')).toHaveCount(1)
  await expect(page.locator('.chart-legend')).toHaveCount(3)
  await expect(page.locator('[data-legend-room]')).toHaveCount(0)
  const tops = (await getPlaces(page)).map((place) => JSON.parse(place)[1][0])
  const steps = tops
    .map((top, index) => top - (tops[index - 1] ?? top))
    .filter((step) => step !== 0)
  // Up when the first chart gets low, and not down again
  expect(steps.filter((step) => step > 0)).toEqual([])
})

/** Two values, like the webservice */
function answerLevels(route: Route) {
  const header = {
    stationName: 'Station',
    parameterId: 'level',
    moduleInstanceId: 'module',
    missVal: '-999',
    startDate: { date: '2026-05-04', time: '00:00:00' },
    endDate: { date: '2026-05-05', time: '00:00:00' },
  }
  const events = ['04', '05'].map((day) => ({
    date: `2026-05-${day}`,
    time: '00:00:00',
    value: day,
    flag: '0',
  }))
  return route.fulfill({ json: { timeSeries: [{ header, events }] } })
}

const chartStory = 'charts/v5/TimeSeriesChartV5/ChangingSeries'

/** The height of the plot of the first chart, once nothing changes */
async function settledPlot(page: Page) {
  await expect(page.locator('[data-legend-room]')).toHaveCount(0)
  const measure = () =>
    page
      .locator('.chart-v5 .chart-container')
      .first()
      .evaluate((plot) => Math.round(plot.getBoundingClientRect().height))
  let last = -1
  await expect
    .poll(async () => {
      const height = await measure()
      const isSame = height === last
      last = height
      return isSame
    })
    .toBe(true)
  return last
}

test.describe('the room is given back', () => {
  type Change = Parameters<NonNullable<Window['changeChart']>>[0]
  const change = (page: Page, value: Change) =>
    page.evaluate((value) => window.changeChart!(value), value)

  for (const { what, during, after } of [
    { what: 'to the first series', during: [{ names: 'other' }], after: {} },
    {
      what: 'without the added series',
      during: [{ names: 'both' }],
      after: {},
    },
    {
      what: 'to the first series, twice',
      during: [{ names: 'other' }, { names: 'first' }, { names: 'both' }],
      after: {},
    },
    {
      what: 'after it was maximized',
      during: [{ names: 'both' }, { maximized: 'second' }],
      after: { maximized: undefined },
    },
    {
      what: 'while it is maximized',
      during: [{ names: 'both' }, { maximized: 'first' }],
      after: { maximized: 'first' },
    },
    {
      what: 'in another width',
      during: [{ names: 'both' }, { width: 420 }],
      after: { width: 420 },
    },
    {
      what: 'in another density',
      during: [{ names: 'both' }, { density: 'touch' }],
      after: { density: 'touch' },
    },
    {
      what: 'in another language',
      during: [{ names: 'both' }, { locale: 'de' }],
      after: { locale: 'de' },
    },
  ] as { what: string; during: Change[]; after: Change }[]) {
    test(what, async ({ mount, page }) => {
      let isHeld = false
      const held: (() => void)[] = []
      await page.route('**/story-fews/**', async (route) => {
        // The page asks for the series that it has again as well
        if (isHeld && route.request().url().includes('added')) {
          await new Promise<void>((resolve) => held.push(resolve))
        }
        await answerLevels(route)
      })
      await mount(chartStory)
      await settledPlot(page)
      await expect(page.locator('.chart-legend')).toHaveCount(2)
      // What it is without anything to wait for
      await change(page, after)
      const expected = {
        first: await settledPlot(page),
        both: 0,
      }
      await change(page, { names: 'both' })
      await expect(page.getByText('Added')).not.toHaveCount(0)
      expected.both = await settledPlot(page)
      expect(expected.both).toBeLessThanOrEqual(expected.first)

      await mount(chartStory)
      await settledPlot(page)
      isHeld = true
      for (const value of during) {
        await change(page, value)
        await page.waitForTimeout(150)
      }
      await change(page, { ...after, names: 'first' })
      expect(await settledPlot(page)).toBe(expected.first)

      await change(page, { names: 'both' })
      await page.waitForTimeout(150)
      isHeld = false
      for (const release of held) release()
      expect(await settledPlot(page)).toBe(expected.both)
    })
  }
})

for (const width of [900, 500]) {
  test(`the legend is not over the plot while a series is added, ${width} px`, async ({
    mount,
    page,
  }) => {
    await page.route('**/story-fews/**', async (route) => {
      // This one does not answer
      if (route.request().url().includes('silent')) return
      await answerLevels(route)
    })
    await mount(chartStory)
    // A title and rows; with the other name there is no title
    const names = Array.from({ length: 12 }, (_, i) => `Level Station ${i}`)
    await page.evaluate((value) => window.changeChart!(value), { names, width })
    const chart = page.locator('.chart-v5').first()
    await expect(chart.locator('.chart-legend-title')).toContainText('Level')
    const before = await settledPlot(page)
    /** How far the shown entries are over the plot */
    const getOverlap = () =>
      chart.evaluate((el) => {
        const plot = el.querySelector('.chart-container')!
        const entries = [...el.querySelectorAll('.chart-legend button')]
        const bottoms = entries.map((it) => it.getBoundingClientRect().bottom)
        return Math.max(...bottoms) - plot.getBoundingClientRect().top
      })
    expect(await getOverlap()).toBeLessThanOrEqual(0)

    await page.evaluate(
      (names) => window.changeChart!({ names }),
      [...names, 'silent'],
    )
    const room = chart.locator('[data-legend-room]')
    await expect(room).toHaveCount(1)
    await page.waitForTimeout(300)
    await expect(chart.locator('.chart-legend-title')).toContainText('Level')
    expect(await getOverlap()).toBeLessThanOrEqual(0)

    await page.evaluate((names) => window.changeChart!({ names }), names)
    expect(await settledPlot(page)).toBe(before)
  })
}
