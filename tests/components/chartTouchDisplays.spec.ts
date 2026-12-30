import { expect, test, type Page } from '@playwright/test'
import { useFingers } from './fingers'
import { mockCharts, NOW } from './lowWindowMocks'

/** Charts read with a finger in the displays that have them */

const HOUR = 3_600_000
const shots = process.env.TOUCH_SHOTS

test.use({ hasTouch: true, isMobile: true, reuseContext: false } as never)

const chart = (page: Page, index = 0) => page.locator('.chart-v5').nth(index)
const line = (page: Page, index = 0) =>
  chart(page, index).locator('[data-layer="crosshair"]')
const lineTime = (page: Page, index = 0) =>
  chart(page, index).locator('[data-crosshair-label="x"] text')
const values = (page: Page, index = 0) =>
  chart(page, index).locator('.chart-legend [data-legend-value]')
const scrollTop = (page: Page) =>
  page
    .locator(':has(> .chart-v5)')
    .first()
    .evaluate((element) => element.scrollTop)

async function shoot(page: Page, name: string) {
  if (!shots) return
  // What opens is not see-through any more
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${shots}/${name}.png` })
}

/** Once the layout is done, which takes a few frames after the chart is there */
async function plotBox(page: Page, index = 0) {
  const plot = chart(page, index).locator(
    '.chart-container > svg > rect:not([data-layer])',
  )
  await expect(plot).toBeVisible()
  let box = (await plot.boundingBox())!
  await expect(async () => {
    const previous = box
    await page.waitForTimeout(100)
    box = (await plot.boundingBox())!
    expect(box).toEqual(previous)
  }).toPass()
  return box
}

async function place(page: Page, x: number, y = 0.5) {
  const box = await plotBox(page)
  return { x: box.x + x * box.width, y: box.y + y * box.height }
}

test.describe('in a low window', () => {
  test.use({ viewport: { width: 844, height: 390 } })

  type Mount = (story: string, props?: object) => Promise<unknown>
  async function open(mount: Mount, page: Page) {
    await page.clock.install({ time: NOW })
    await mockCharts(page)
    await mount('layouts/DefaultLayout/Page', {
      start: '/topology/t/node/inland/real-series',
    })
    await expect(page.getByTestId('run-line-t0').first()).toBeVisible()
    return plotBox(page)
  }

  /** The title, the time and the entries: on one row, whole and apart */
  const readRow = (page: Page) =>
    chart(page).evaluate((element) => {
      const legend = element.querySelector('.chart-legend')!
      const parts = [
        ...legend.querySelectorAll(
          '.chart-legend-title > span, [role="toolbar"] button',
        ),
      ].map((part) => part.getBoundingClientRect())
      const middles = parts.map(({ top, height }) => top + height / 2)
      return {
        height: legend.getBoundingClientRect().height,
        isOneRow: Math.max(...middles) - Math.min(...middles) < 6,
        areApart: parts.every(
          ({ left }, index) =>
            index === 0 || left >= parts[index - 1].right - 0.5,
        ),
        isInside:
          parts.at(-1)!.right <= element.getBoundingClientRect().right + 0.5,
      }
    })

  test('the title and the series stay on their row', async ({
    mount,
    page,
  }) => {
    const before = await open(mount, page)
    const row = await readRow(page)
    expect(row).toMatchObject({ isOneRow: true, areApart: true })
    const fingers = await useFingers(page)
    await fingers.drag([await place(page, 0.1)], [await place(page, 0.3)])
    await expect(line(page)).toBeVisible()
    await expect(values(page)).not.toHaveCount(0)
    expect(await readRow(page)).toEqual({ ...row, isInside: true })
    expect(await plotBox(page)).toEqual(before)
    await shoot(page, 'low-page')
  })

  for (const [name, shared] of [
    ['short', 'Discharge Example Weir'],
    ['long', 'Discharge Example Weir of the made-up upper basin'],
  ]) {
    test(`the time counts in the row of a ${name} title`, async ({
      mount,
      page,
    }) => {
      await page.route('**/story-fews/**', (route) =>
        route.fulfill({ json: timeSeries(Date.UTC(2026, 11, 20), 168) }),
      )
      const items = ['Forecast', 'Hindcast', 'Upper', 'Lower'].map(
        (kind, index) => ({
          request: `s${index}`,
          legend: `${shared} ${kind}`,
          type: 'line',
          lineStyle: 'solid',
          color: '#1e88e5',
          yAxis: { axisPosition: 'left', axisLabel: 'Discharge' },
        }),
      )
      const rows = new Set<boolean>()
      for (let width = 260; width <= 820; width += 80) {
        await mount('charts/v5/ChartLegendV5/DisplayLegend', {
          items,
          width: `${width}px`,
          height: '300px',
          density: 'touch',
          selected: '2026-12-21T00:00:00Z',
        })
        const before = await plotBox(page)
        const row = await readRow(page)
        rows.add(row.isOneRow)
        const fingers = await useFingers(page)
        await fingers.tap(await place(page, 0.75))
        const time = chart(page).locator('[data-legend-time]')
        await expect(time, `at ${width}`).toHaveText('25 Dec, 06:00')
        await expect(values(page).first()).toContainText('1.26')
        const { height, isOneRow } = row
        const after = await readRow(page)
        expect(after, `at ${width}`).toMatchObject({
          height,
          isOneRow,
          isInside: true,
        })
        if (isOneRow) expect(after.areApart, `at ${width}`).toBe(true)
        expect(await plotBox(page), `at ${width}`).toEqual(before)
        await shoot(page, `low-${name}-${width}`)
      }
      // Both ways have been there
      expect(rows.size).toBe(2)
    })
  }

  test('sideways reads, up scrolls to the next chart', async ({
    mount,
    page,
  }) => {
    await open(mount, page)
    const fingers = await useFingers(page)
    const start = await place(page, 0.2)
    // As a finger does: not quite level
    await fingers.drag([start], [{ x: start.x + 250, y: start.y - 25 }])
    await expect(line(page)).toBeVisible()
    await page.waitForTimeout(300)
    expect(await scrollTop(page)).toBe(0)

    const time = await lineTime(page).textContent()
    const next = await chart(page, 1).evaluate(
      (element) =>
        element.getBoundingClientRect().top -
        element.parentElement!.getBoundingClientRect().top,
    )
    const low = await place(page, 0.5, 0.95)
    // Off the screen by more than half; the stop does the rest
    await fingers.drag([low], [{ x: low.x + 15, y: low.y - next + 40 }])
    await expect
      .poll(async () => Math.abs((await scrollTop(page)) - next))
      .toBeLessThan(2)
    // The line is where it was, in the next chart too
    await expect(line(page, 1)).toBeVisible()
    await expect(lineTime(page, 1)).toHaveText(time!)
    await shoot(page, 'low-next-chart')
  })
})

test('a tooltip and the list are whole in a low window', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.route('**/story-fews/**', (route) =>
    route.fulfill({ json: timeSeries(Date.UTC(2026, 11, 20), 168) }),
  )
  const items = Array.from({ length: 12 }, (_, index) => ({
    request: `s${index}`,
    legend: `Discharge Example Weir ${'ABCDEFGHIJKL'[index]} with a long name`,
    type: 'line',
    lineStyle: 'solid',
    color: '#1e88e5',
    yAxis: { axisPosition: 'left', axisLabel: 'Discharge' },
  }))
  const props = { items, width: '800px', height: '300px', density: 'touch' }
  const isInView = (selector: string) =>
    page
      .locator(selector)
      .filter({ visible: true })
      .evaluate((element) => {
        const box = element.getBoundingClientRect()
        const isInside =
          box.top >= 0 &&
          box.left >= 0 &&
          box.bottom <= innerHeight &&
          box.right <= innerWidth
        // What is on top at its corners: not cut off by the chart
        const inset = 24
        return (
          isInside &&
          [box.top + inset, box.bottom - inset].every((y) =>
            element.contains(
              document.elementFromPoint(box.left + box.width / 2, y),
            ),
          )
        )
      })

  await mount('charts/v5/ChartLegendV5/DisplayLegend', props)
  const plot = await plotBox(page)
  expect(plot.height).toBeGreaterThan(100)
  await page.locator('[data-legend-more]').tap()
  await expect(page.getByRole('dialog')).toContainText('Weir L')
  await expect.poll(() => isInView('[role="dialog"]')).toBe(true)
  await shoot(page, 'low-list')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()

  await mount('charts/v5/ChartLegendV5/DisplayLegend', {
    ...props,
    items: items.slice(0, 5),
    placement: 'upper left',
  })
  await expect(page.locator('[data-legend-more]')).toContainText('Legend')
  const fingers = await useFingers(page)
  const point = await place(page, 0.5)
  await fingers.down(point)
  await fingers.moveTo([point], [{ x: point.x + 6, y: point.y }])
  const tooltip = page.locator('.fews-chart-tooltip:visible')
  await expect(tooltip).toContainText('E')
  const box = (await tooltip.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(390)
  await shoot(page, 'low-tooltip')
  await fingers.up()
})

/** A value for each hour: the hour, divided by 100 */
function timeSeries(start: number, hours: number) {
  const at = (hour: number) => {
    const time = new Date(start + hour * HOUR).toISOString()
    return { date: time.slice(0, 10), time: time.slice(11, 19) }
  }
  return {
    timeSeries: [
      {
        header: {
          locationId: 'North',
          stationName: 'North gauge',
          parameterId: 'H',
          moduleInstanceId: 'Gauges',
          units: 'm',
          missVal: '-999',
          timeStep: { unit: 'hour' },
          startDate: at(0),
          endDate: at(hours),
        },
        events: Array.from({ length: hours + 1 }, (_, hour) => ({
          ...at(hour),
          value: (hour / 100).toFixed(2),
          flag: '0',
        })),
      },
    ],
  }
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('reads, moves and zooms a chart of the analysis', async ({
    mount,
    page,
  }) => {
    await page.route('**/test-fews/**', (route) =>
      route.fulfill({
        json: new URL(route.request().url()).pathname.endsWith('/timeseries')
          ? timeSeries(Date.UTC(2025, 0, 1), 24)
          : {},
      }),
    )
    await mount('analysis/AnalysisDisplayComponent/Default', {
      withChart: true,
    })
    await expect(chart(page).locator('path[data-mark="line"]')).toBeVisible()
    const fingers = await useFingers(page)
    await fingers.tap(await place(page, 0.5))
    await expect(lineTime(page)).toContainText('1 Jan 2025, 12:')
    await expect(values(page).first()).toContainText('0.12')
    await shoot(page, 'analysis')

    const reset = chart(page).locator('.chart-reset-zoom')
    const box = await plotBox(page)
    const axis = (part: number) => ({
      x: box.x + part * box.width,
      y: box.y + box.height + 12,
    })
    await fingers.drag([axis(0.7)], [axis(0.4)])
    await expect(reset).toBeVisible()
    await reset.tap()
    await expect(reset).toHaveCount(0)
    await fingers.drag(
      [await place(page, 0.4), await place(page, 0.6)],
      [await place(page, 0.2), await place(page, 0.8)],
    )
    await expect(reset).toBeVisible()
  })
})

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 1180, height: 820 } })

  test('reads a chart next to a map, which stays as it is', async ({
    mount,
    page,
  }) => {
    await page.clock.install({ time: NOW })
    await mockCharts(page)
    await mount('layouts/DefaultLayout/Page', {
      start: '/topology/t/node/inland/split-series',
    })
    const map = page.getByText('The map', { exact: true })
    await expect(map).toBeVisible()
    const before = await plotBox(page)
    const mapBefore = await map.boundingBox()
    const fingers = await useFingers(page)
    // Towards the map
    await fingers.drag([await place(page, 0.8)], [await place(page, 0.3)])
    await expect(line(page)).toBeVisible()
    await expect(values(page)).not.toHaveCount(0)
    expect(await plotBox(page)).toEqual(before)
    expect(await map.boundingBox()).toEqual(mapBefore)
    await shoot(page, 'beside-map')
  })
})
