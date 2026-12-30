import { expect, test, type Page } from '@playwright/test'
import { mockCharts, NOW } from './lowWindowMocks'

/** The charts of a display share their left and right edge, also out of view */

const PORTRAIT = { width: 390, height: 844 }
const LANDSCAPE = { width: 844, height: 390 }
const CHARTS = 6

test.use({ reuseContext: false } as never)
test.use({ hasTouch: true, isMobile: true, viewport: PORTRAIT })

/** Of each chart its drawing and its plot, and whether it is in view */
const readCharts = (page: Page) =>
  page.locator('.chart-v5').evaluateAll((charts) =>
    charts.map((chart) => {
      const scroller = chart.parentElement!.getBoundingClientRect()
      const { top, height } = chart.getBoundingClientRect()
      const shown =
        Math.min(top + height, scroller.bottom) - Math.max(top, scroller.top)
      const container = chart.querySelector('.chart-container')!
      const plot = container
        .querySelector(':scope > svg > rect:not([data-layer])')!
        .getBoundingClientRect()
      const box = container.getBoundingClientRect()
      return {
        isInView: shown > height / 2,
        width: box.width,
        drawn: container.querySelector(':scope > svg')!.getBoundingClientRect()
          .width,
        left: Math.round(plot.left - box.left),
        plot: Math.round(plot.width),
      }
    }),
  )

/** The charts in view fill their width, with their plots below each other */
async function expectFullWidth(page: Page, window: typeof PORTRAIT) {
  await expect(async () => {
    const charts = await readCharts(page)
    const inView = charts.filter((chart) => chart.isInView)
    expect(inView.length).toBeGreaterThan(0)
    // Others are out of view, else this shows nothing
    expect(inView.length).toBeLessThan(CHARTS)
    for (const chart of inView) {
      expect(chart.width).toBeGreaterThan(window.width - 40)
      expect(chart.drawn).toBeCloseTo(chart.width, 0)
      // Beside the plot are only the labels of the axis and the buttons
      expect(chart.width - chart.plot).toBeLessThan(160)
      expect(chart).toMatchObject({
        left: inView[0].left,
        plot: inView[0].plot,
      })
    }
  }).toPass()
}

test('a turned display has its new width in view at once', async ({
  mount,
  page,
}) => {
  await page.clock.install({ time: NOW })
  // The second chart has the widest labels, so the others make room for them
  await mockCharts(page, { charts: CHARTS, scales: [1, 1_000_000] })
  await mount('layouts/DefaultLayout/Page', {
    start: '/topology/t/node/inland/real-series',
  })
  await expect(page.locator('.chart-v5 .chart-container > svg')).toHaveCount(
    CHARTS,
  )
  await expectFullWidth(page, PORTRAIT)

  // Nothing is scrolled: the charts that are out of view stay there
  await page.setViewportSize(LANDSCAPE)
  await expectFullWidth(page, LANDSCAPE)
  await page.setViewportSize(PORTRAIT)
  await expectFullWidth(page, PORTRAIT)

  // The last chart, which has not been in view since the turns, fits the first
  await page.setViewportSize(LANDSCAPE)
  await expectFullWidth(page, LANDSCAPE)
  const [first] = await readCharts(page)
  await page.locator('.chart-v5').last().scrollIntoViewIfNeeded()
  await expect(async () => {
    const last = (await readCharts(page)).at(-1)!
    expect(last).toMatchObject({
      isInView: true,
      left: first.left,
      plot: first.plot,
    })
  }).toPass()
})
