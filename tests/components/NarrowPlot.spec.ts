import { expect, test, type Page } from '@playwright/test'
import { display, story } from './chartDisplayMocks'
import { mockCharts, NOW } from './lowWindowMocks'

const chart = { canMaximize: true, imageActions: true, height: '320px' }

/** Where the plot ends, and what of the chart lies over each other or is cut */
const readChart = (page: Page) =>
  page.evaluate(() => {
    const chart = document.querySelector('.chart-v5')!
    const edges = chart.getBoundingClientRect()
    const box = (element: Element) => element.getBoundingClientRect()
    const buttons = [...chart.querySelectorAll('.chart-corner-actions button')]
    const legend = [
      ...chart.querySelectorAll(
        '.chart-legend [role="toolbar"] :is([data-legend-entry], [data-legend-more]), .chart-legend-title > span',
      ),
    ]
    const faults: string[] = []
    for (const part of legend) {
      const a = box(part)
      if (a.right > edges.right + 0.5) faults.push(`${part.textContent} is out`)
      for (const button of buttons) {
        const b = box(button)
        if (
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5
        )
          faults.push(`${part.textContent} is under a button`)
      }
    }
    const labels = [
      ...chart.querySelectorAll('[data-scale][data-position="bottom"] text'),
    ].filter(
      (label) =>
        label.textContent && label.getAttribute('visibility') !== 'hidden',
    )
    for (const label of labels) {
      if (box(label).right > edges.right + 0.5)
        faults.push(`${label.textContent} is cut off`)
    }
    const plot = box(chart.querySelector('.chart-container > svg > rect')!)
    // The edge of a button for touch can be over the corner of the plot
    for (const button of buttons) {
      const { left, bottom } = box(button)
      if (left < plot.right - 1 && bottom > plot.top + 10)
        faults.push('a button is on the plot')
    }
    return {
      faults,
      rightOfPlot: Math.round(edges.right - plot.right),
      height: Math.round(plot.height),
      labels: labels.map((label) => label.textContent),
      rows: new Set(legend.map((part) => Math.round(box(part).top))).size,
      isRow: Math.abs(box(buttons[0]).top - box(buttons[1]).top) < 1,
    }
  })

const names = ['Forecast', 'Hindcast', 'Upper', 'Lower', 'Measured', 'Extra']
/** They share the title "Discharge Weir", if they have one */
const seriesOf = (count: number, hasTitle = true) =>
  names
    .slice(0, count)
    .map((name) => ({ name: hasTitle ? `Discharge Weir ${name}` : name }))
const WIDTHS = [240, 270, 300, 330, 358, 390, 420, 450, 479]

for (const density of ['compact', 'touch']) {
  for (const { count, hasTitle, isRow } of [
    { count: 2, hasTitle: true, isRow: false },
    { count: 3, hasTitle: true, isRow: false },
    { count: 6, hasTitle: true, isRow: false },
    // Without a title the legend is too low for a column beside it
    { count: 1, hasTitle: false, isRow: true },
  ]) {
    test(`a narrow plot has the room beside it: ${count} series, ${density}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 700, height: 600 })
      const items = await display(page, seriesOf(count, hasTitle))
      const props = { ...chart, items, density }
      const component = await mount(story, { ...props, width: '300px' })
      await expect(page.locator('.chart-corner-actions button')).toHaveCount(2)
      for (const width of WIDTHS) {
        await component.update({ ...props, width: `${width}px` })
        await expect
          .poll(async () => (await readChart(page)).rightOfPlot, {
            message: `${width}px`,
          })
          .toBe(12)
        const now = await readChart(page)
        expect(now.faults, `${width}px`).toEqual([])
        expect(now.isRow).toBe(isRow)
        // The period ends at midnight, below the end of the plot
        if (width === 390) expect(now.labels.at(-1)).toBe('27 Dec')
      }
      await component.update({ ...props, width: '520px' })
      await expect
        .poll(async () => (await readChart(page)).rightOfPlot)
        .toBeGreaterThanOrEqual(44)
      const wide = await readChart(page)
      expect(wide.isRow).toBe(false)
      expect(wide.faults).toEqual([])
    })
  }
}

test('several series without a title keep the buttons beside the plot', async ({
  mount,
  page,
}) => {
  const items = await display(page, seriesOf(3, false))
  await mount(story, { ...chart, items, width: '390px', density: 'touch' })
  await expect(page.locator('.chart-corner-actions button')).toHaveCount(2)
  await expect
    .poll(async () => (await readChart(page)).rightOfPlot)
    .toBeGreaterThanOrEqual(44)
  expect((await readChart(page)).faults).toEqual([])
})

test('a narrow chart with a right axis keeps the room for its values', async ({
  mount,
  page,
}) => {
  const [left, right] = seriesOf(2)
  const items = await display(page, [left, { ...right, rightAxis: 'Level' }])
  await mount(story, {
    items,
    canMaximize: true,
    imageActions: true,
    width: '358px',
    height: '320px',
  })
  await expect(page.locator('.chart-corner-actions button')).toHaveCount(2)
  await expect
    .poll(async () => (await readChart(page)).rightOfPlot)
    .toBeGreaterThanOrEqual(50)
  expect((await readChart(page)).faults).toEqual([])
})

test.describe('the name of the plot', () => {
  test.use({ hasTouch: true, isMobile: true })

  const LONG = 'Hochwasservorhersage für das obere Einzugsgebiet'

  for (const { width, plot, isBeside } of [
    { width: 390, plot: 'Upper basin', isBeside: true },
    { width: 390, plot: LONG, isBeside: true },
    { width: 320, plot: 'Upper', isBeside: true },
    { width: 320, plot: LONG, isBeside: false },
  ]) {
    test(`the plot name is ${isBeside ? 'beside' : 'below'} the buttons: ${plot}, ${width}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.clock.install({ time: NOW })
      await mockCharts(page, { plots: [plot, 'Lower basin'] })
      await mount('layouts/DefaultLayout/Page', {
        start: '/topology/t/node/inland/real-series',
        layout: 'framed',
      })
      const bar = page.locator('.window-bar')
      const text = bar.locator('[data-title-text]')
      await expect(text).toHaveText(plot)
      const read = () =>
        bar.evaluate((element) => {
          const box = (selector: string) =>
            element.querySelector(selector)!.getBoundingClientRect()
          const choice = box(
            '[data-name="ui-segmented-control"], [role="radiogroup"], [role="group"]',
          )
          const name = box('[data-title-text]')
          const download = [...element.querySelectorAll('button')]
            .at(-1)!
            .getBoundingClientRect()
          return {
            isBeside: name.top < choice.bottom && name.left >= choice.right,
            isClear: name.top >= download.bottom || name.right <= download.left,
            width: name.width,
          }
        })
      await expect.poll(async () => (await read()).isBeside).toBe(isBeside)
      const { isClear, width: textWidth } = await read()
      expect(isClear).toBe(true)
      // All of a short name; of a long one enough to know it by
      if (plot === LONG) expect(textWidth).toBeGreaterThanOrEqual(110)
      else
        expect(
          await text.evaluate((name) => name.scrollWidth <= name.clientWidth),
        ).toBe(true)
    })
  }
})
