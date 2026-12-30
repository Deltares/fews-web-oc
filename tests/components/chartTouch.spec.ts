import { expect, test, type Page } from '@playwright/test'
import { useFingers } from './fingers'

const story = 'charts/v5/ChartLegendV5/DisplayLegend'
const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 20)
const HOURS = 168
/** Of each series: the start and the slope, so each time has its own value */
const LINES = [
  [0, 0.01],
  [1, 0.02],
  [2, 0.03],
  [3, 0.04],
  [4, 0.05],
]
const colors = ['#1e88e5', '#b71c1c', '#2e7d32', '#8e63b5', '#ef6c00']
const names = ['Forecast', 'Hindcast', 'Upper', 'Lower', 'Measured']
const shots = process.env.TOUCH_SHOTS

test.use({ hasTouch: true, isMobile: true })
test.use({ viewport: { width: 390, height: 844 } })

/** `count` series with a value for each hour; the second one ends halfway */
async function display(page: Page, count = LINES.length) {
  await page.route('**/story-fews/**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('locationIds')!
    const index = Number(key.slice(1))
    const [start, slope] = LINES[index]
    const at = (hour: number) => {
      const time = new Date(START + hour * HOUR).toISOString()
      return { date: time.slice(0, 10), time: time.slice(11, 19) }
    }
    const last = index === 1 ? HOURS / 2 : HOURS
    return route.fulfill({
      json: {
        timeSeries: [
          {
            header: {
              stationName: key,
              parameterId: 'Q',
              moduleInstanceId: 'module',
              units: 'm3/s',
              missVal: '-999',
              startDate: at(0),
              endDate: at(last),
            },
            events: Array.from({ length: last + 1 }, (_, hour) => ({
              ...at(hour),
              value: (start + slope * hour).toFixed(3),
              flag: '0',
            })),
          },
        ],
      },
    })
  })
  return LINES.slice(0, count).map((_, index) => ({
    request: `s${index}`,
    legend: `Discharge Example Weir ${names[index]}`,
    type: 'line',
    lineStyle: 'solid',
    color: colors[index],
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    yAxis: { axisPosition: 'left', axisLabel: 'Discharge' },
  }))
}

async function shoot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` })
}

const phone = { width: '358px', height: '420px', density: 'touch' }
const chart = (page: Page, index = 0) => page.locator('.chart-v5').nth(index)
const entry = (page: Page, name: string, index = 0) =>
  chart(page, index)
    .locator('.chart-legend button[data-legend-entry]')
    .filter({ hasText: name })
const line = (page: Page, index = 0) =>
  chart(page, index).locator('[data-layer="crosshair"]')
const lineTime = (page: Page, index = 0) =>
  chart(page, index).locator('[data-crosshair-label="x"] text')
const tooltip = (page: Page) => page.locator('.fews-chart-tooltip:visible')
const resetZoom = (page: Page, index = 0) =>
  chart(page, index).locator('.chart-reset-zoom')
const list = (page: Page) => page.getByRole('dialog')

async function plotBox(page: Page, index = 0) {
  const plot = chart(page, index).locator(
    '.chart-container > svg > rect:not([data-layer])',
  )
  await expect(plot).toBeVisible()
  return (await plot.boundingBox())!
}

/** Once the layout is done, which takes a few frames after the chart is there */
async function settledPlotBox(page: Page) {
  let box = await plotBox(page)
  await expect(async () => {
    const previous = box
    await page.waitForTimeout(100)
    box = await plotBox(page)
    expect(box).toEqual(previous)
  }).toPass()
  return box
}

/** A place in the plot, as parts of its width and height */
async function place(page: Page, x: number, y = 0.5, index = 0) {
  const box = await plotBox(page, index)
  return { x: box.x + x * box.width, y: box.y + y * box.height }
}

/** On the axis, below the plot */
async function onAxis(page: Page, x: number, index = 0) {
  const box = await plotBox(page, index)
  return { x: box.x + x * box.width, y: box.y + box.height + 12 }
}

test('a finger reads the values in the legend, also after it is lifted', async ({
  mount,
  page,
}) => {
  const items = await display(page, 3)
  await mount(story, { ...phone, items })
  await expect(entry(page, 'Forecast')).toBeVisible()
  await expect(page.locator('[data-legend-value]')).toHaveCount(0)
  const before = await settledPlotBox(page)
  const fingers = await useFingers(page)
  const [from, to] = [await place(page, 0.2), await place(page, 0.25)]

  await fingers.down(from)
  await fingers.moveTo([from], [to])
  // 42 hours after the start
  await expect(lineTime(page)).toContainText('21 Dec 2026, 18:00')
  await expect(entry(page, 'Forecast')).toContainText('0.42')
  await fingers.up()

  await expect(line(page)).toBeVisible()
  await expect(entry(page, 'Forecast')).toContainText('0.42')
  await expect(tooltip(page)).toHaveCount(0)
  // The plot does not move under the finger
  expect(await plotBox(page)).toEqual(before)
  // With one time on screen the legend does not have to say it
  await expect(page.locator('[data-legend-time]')).toHaveCount(0)

  await page.locator('[data-legend-more]').tap()
  await expect(list(page)).toContainText('21 Dec 2026')
  await expect(list(page)).toContainText('Hindcast1.84')
  await expect(list(page)).toContainText('Upper3.26')
})

test('the legend says of which of two times its values are', async ({
  mount,
  page,
}) => {
  const items = await display(page)
  const props = {
    ...phone,
    items,
    height: '230px',
    selected: '2026-12-21T00:00:00Z',
  }
  const component = await mount(story, props)
  const time = page.locator('[data-legend-time]')
  // The plot is too low for labels at the lines
  await expect(entry(page, 'Forecast')).toContainText('0.2')
  await expect(time).toHaveCount(0)
  const before = await settledPlotBox(page)
  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.75))
  await expect(entry(page, 'Forecast')).toContainText('1.3')
  await expect(time).toHaveText('25 Dec, 06:00')
  // Both are in the plot
  await expect(line(page)).toBeVisible()
  await expect(page.locator('[data-cross-section-callout] text')).toHaveText(
    /^21 Dec/,
  )
  expect(await plotBox(page)).toEqual(before)

  // Half a label of the selected time says nothing
  const selected = page.locator('[data-cross-section-callout]')
  await expect(selected).toHaveCSS('opacity', '1')
  await fingers.tap(await place(page, 0.3))
  await expect(selected).toHaveCSS('opacity', '0')
  await fingers.tap(await place(page, 0.75))
  await expect(selected).toHaveCSS('opacity', '1')

  // Not of the selected time, which can move meanwhile
  await component.update({ ...props, selected: '2026-12-22T00:00:00Z' })
  await expect(entry(page, 'Forecast')).toContainText('1.3')

  await fingers.tap(await onAxis(page, 0.5))
  await expect(line(page)).toBeHidden()
  await expect(entry(page, 'Forecast')).toContainText('0.5')
  await expect(time).toHaveCount(0)
})

test('a drag along the axis moves the linked charts, two fingers zoom', async ({
  mount,
  page,
}) => {
  const items = await display(page, 3)
  // The density for a mouse, as on a laptop with a touch screen
  const props = { ...phone, density: 'compact', items, charts: 2 }
  await mount(story, { ...props, height: '800px' })
  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.5))
  // One line in both charts, each with its own legend
  for (const index of [0, 1]) {
    await expect(line(page, index)).toBeVisible()
    await expect(entry(page, 'Forecast', index)).toContainText('0.84')
  }
  await expect(resetZoom(page)).toHaveCount(0)

  const from = await onAxis(page, 0.75)
  await fingers.drag([from], [await onAxis(page, 0.5)])
  // A quarter of the week later: from 21 to 28 December
  for (const index of [0, 1]) {
    await expect(resetZoom(page, index)).toHaveAccessibleName(
      /showing 21 Dec.*28 Dec/,
    )
  }
  // The line keeps its time
  await expect(lineTime(page)).toContainText('23 Dec 2026, 12:00')
  await expect(entry(page, 'Forecast')).toContainText('0.84')

  // The button is small, but not the area to tap
  const area = await resetZoom(page).evaluate((button) => {
    const { width, height } = getComputedStyle(button, '::before')
    return [Number.parseFloat(width), Number.parseFloat(height)]
  })
  expect(Math.min(...area)).toBeGreaterThanOrEqual(44)
  await resetZoom(page).tap()
  await expect(resetZoom(page)).toHaveCount(0)
  await expect(resetZoom(page, 1)).toHaveCount(0)
  await expect(line(page)).toBeVisible()

  await fingers.drag(
    [await place(page, 0.4), await place(page, 0.6)],
    [await place(page, 0.15), await place(page, 0.85)],
  )
  // Around the same middle, so of the 7 days 2 are left
  await expect(resetZoom(page, 1)).toHaveAccessibleName(/22 Dec.*24 Dec/)
  // A double tap reads
  await fingers.tap(await place(page, 0.9))
  await fingers.tap(await place(page, 0.9))
  await expect(resetZoom(page)).toBeVisible()
})

test('has no values of a line that is out of view', async ({ mount, page }) => {
  const items = await display(page, 3)
  await mount(story, { ...phone, items })
  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.1))
  const values = page.locator('[data-legend-value]')
  await expect(values).not.toHaveCount(0)
  await fingers.drag([await onAxis(page, 0.8)], [await onAxis(page, 0.3)])
  await expect(line(page)).toBeHidden()
  await expect(values).toHaveCount(0)
  await page.locator('[data-legend-more]').tap()
  await expect(page.locator('[data-legend-list-time]')).toBeEmpty()
  await page.keyboard.press('Escape')
  await expect(list(page)).toBeHidden()

  await fingers.drag([await onAxis(page, 0.3)], [await onAxis(page, 0.8)])
  await expect(line(page)).toBeVisible()
  await expect(entry(page, 'Forecast')).toContainText('0.17')
})

test('up and down scrolls the page, and a cancelled gesture changes nothing', async ({
  mount,
  page,
}) => {
  const items = await display(page, 3)
  await mount(story, { ...phone, items, height: '1500px', charts: 2 })
  const fingers = await useFingers(page)
  const start = await place(page, 0.5, 0.9)
  await fingers.drag([start], [{ x: start.x + 20, y: start.y - 250 }])
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(100)
  await expect(line(page)).toBeHidden()
  await page.evaluate(() => window.scrollTo(0, 0))

  const move = async () => {
    const from = await onAxis(page, 0.75)
    await fingers.down(from)
    await fingers.moveTo([from], [await onAxis(page, 0.5)])
    await expect(resetZoom(page)).toBeVisible()
  }
  await move()
  await fingers.cancel()
  await expect(resetZoom(page)).toHaveCount(0)
  await expect(resetZoom(page, 1)).toHaveCount(0)

  // Back to an earlier zoom, which was a choice
  await fingers.drag(
    [await place(page, 0.4), await place(page, 0.6)],
    [await place(page, 0.15), await place(page, 0.85)],
  )
  await expect(resetZoom(page)).toHaveAccessibleName(/22 Dec.*24 Dec/)
  const zoomed = await resetZoom(page).getAttribute('aria-label')
  await move()
  await expect(resetZoom(page)).not.toHaveAccessibleName(zoomed!)
  await fingers.cancel()
  await expect(resetZoom(page)).toHaveAccessibleName(zoomed!)
})

test('zooming out ends, for a finger and a mouse wheel', async ({
  mount,
  page,
}) => {
  const items = await display(page, 3)
  await mount(story, { ...phone, items, charts: 2, height: '800px' })
  const fingers = await useFingers(page)
  const name = () => resetZoom(page).getAttribute('aria-label')
  // Not around the middle, so the same step again would move the chart
  const pinchOut = async () =>
    fingers.drag(
      [await place(page, 0.1), await place(page, 0.9)],
      [await place(page, 0.1), await place(page, 0.2)],
    )
  await pinchOut()
  await expect(resetZoom(page)).toBeVisible()
  for (let step = 0; step < 3; step++) await pinchOut()
  // A year around the period of a week
  const atLimit = await name()
  expect(atLimit).toMatch(/showing 14 Nov 2026.*14 Nov 2027/)
  await expect(resetZoom(page, 1)).toHaveAccessibleName(atLimit!)
  const ticks = page.locator('.chart-container [data-scale]')
  const before = await ticks.allTextContents()
  await pinchOut()
  expect(await name()).toBe(atLimit)

  const mouse = await place(page, 0.8)
  await page.mouse.move(mouse.x, mouse.y)
  await page.keyboard.down('Shift')
  for (let step = 0; step < 4; step++) await page.mouse.wheel(0, 500)
  await page.keyboard.up('Shift')
  await page.waitForTimeout(100)
  expect(await name()).toBe(atLimit)
  expect(await ticks.allTextContents()).toEqual(before)

  // It still moves, and zooms in again
  await fingers.drag([await onAxis(page, 0.7)], [await onAxis(page, 0.4)])
  await expect(resetZoom(page)).not.toHaveAccessibleName(atLimit!)
  await fingers.drag(
    [await place(page, 0.4), await place(page, 0.6)],
    [await place(page, 0.1), await place(page, 0.9)],
  )
  await expect(resetZoom(page)).toBeVisible()
  await resetZoom(page).tap()
  await expect(resetZoom(page)).toHaveCount(0)
})

test('a mouse and a finger take turns', async ({ mount, page }) => {
  const items = await display(page, 3)
  await mount(story, { ...phone, items })
  const fingers = await useFingers(page)
  const values = page.locator('[data-legend-value]')

  const hover = await place(page, 0.3)
  await page.mouse.move(hover.x, hover.y)
  await expect(tooltip(page)).toBeVisible()
  await expect(values).toHaveCount(0)

  await fingers.tap(await place(page, 0.5))
  await expect(entry(page, 'Forecast')).toContainText('0.84')
  await expect(tooltip(page)).toHaveCount(0)

  // The mouse takes the place of the line
  await page.mouse.move(hover.x + 5, hover.y)
  await expect(tooltip(page)).toBeVisible()
  await expect(values).toHaveCount(0)
  await page.mouse.move(0, 0)
  await expect(line(page)).toBeHidden()

  // And still zooms and resets as before
  await page.mouse.move(hover.x, hover.y)
  await page.mouse.down()
  const end = await place(page, 0.6)
  await page.mouse.move(end.x, end.y, { steps: 5 })
  await page.mouse.up()
  await expect(resetZoom(page)).toBeVisible()
  await page.mouse.dblclick(hover.x, hover.y)
  await expect(resetZoom(page)).toHaveCount(0)
})

test('the line goes with Escape and with another display, not with new values', async ({
  mount,
  page,
}) => {
  const items = await display(page, 3)
  const props = { ...phone, items, charts: 2, height: '800px' }
  const component = await mount(story, props)
  const fingers = await useFingers(page)
  const read = async () => {
    await fingers.tap(await place(page, 0.5))
    await expect(line(page, 1)).toBeVisible()
  }
  await read()
  // First closes the list
  await page.locator('[data-legend-more]').first().tap()
  await expect(list(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list(page)).toBeHidden()
  await expect(line(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(line(page)).toBeHidden()
  await expect(line(page, 1)).toBeHidden()
  await expect(page.locator('[data-legend-value]')).toHaveCount(0)

  await read()
  // Loads the values of a longer period
  const axis = page.locator('.chart-container [data-scale="x"]').first()
  const before = await axis.textContent()
  await component.update({
    ...props,
    period: ['2026-12-20T00:00:00Z', '2026-12-30T00:00:00Z'],
  })
  await expect(axis).not.toHaveText(before!)
  await expect(line(page)).toBeVisible()
  await expect(entry(page, 'Forecast')).toContainText('0.84')

  await component.update({ ...props, items: items.slice(0, 2) })
  await expect(entry(page, 'Upper')).toHaveCount(0)
  await expect(line(page)).toBeHidden()
  await expect(line(page, 1)).toBeHidden()
})

test('does not announce the values at each move', async ({ mount, page }) => {
  const items = await display(page, 3)
  await mount(story, { ...phone, items })
  const words = page.locator('[data-chart-in-words]')
  await expect(words).toContainText('Discharge')
  const before = await words.textContent()
  const fingers = await useFingers(page)
  await fingers.drag([await place(page, 0.2)], [await place(page, 0.5)])
  // To find, on the button of the series
  await expect(entry(page, 'Forecast')).toHaveAccessibleName(
    'Discharge Example Weir Forecast 0.84',
  )
  await expect(words).toHaveText(before!)
  await expect(
    chart(page)
      .locator('[aria-live], [role="status"], output')
      .filter({
        has: page.locator('[data-legend-value]'),
      }),
  ).toHaveCount(0)
})

test('the time is beside the series when they have no title', async ({
  mount,
  page,
}) => {
  const items = (await display(page)).map((item, index) => ({
    ...item,
    legend: `${names[index]} with a rather long name of a place`,
  }))
  for (const placement of ['above chart', 'upper left']) {
    await mount(story, {
      ...phone,
      items: placement === 'above chart' ? items : items.slice(0, 2),
      placement,
      selected: '2026-12-21T00:00:00Z',
    })
    await expect(page.locator('.chart-legend-title')).toHaveCount(0)
    const legend = page.locator('.chart-legend')
    await expect(legend).toBeVisible()
    const before = await settledPlotBox(page)
    const height = (await legend.boundingBox())!.height
    const fingers = await useFingers(page)
    await fingers.tap(await place(page, 0.75, 0.8))
    await expect(page.locator('[data-legend-time]')).toHaveText('25 Dec, 06:00')
    // The name gives way, not the value
    await expect(entry(page, 'Forecast')).toContainText('1.')
    const value = entry(page, 'Forecast').locator('[data-legend-value]')
    const [inner, outer] = [
      (await value.boundingBox())!,
      (await entry(page, 'Forecast').boundingBox())!,
    ]
    expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width)
    expect(await plotBox(page)).toEqual(before)
    const after = (await legend.boundingBox())!
    expect(after.height).toBeCloseTo(height, 0)
    expect(after.x + after.width).toBeLessThanOrEqual(390)
    await shoot(page, `no-title-${placement}`)
  }
})

test('reads the lowest and highest value of an ensemble', async ({
  mount,
  page,
}) => {
  const [item] = await display(page, 1)
  await page.route('**/story-fews/**', (route) =>
    route.fulfill({
      json: {
        timeSeries: [1, 2, 4].map((value, member) => ({
          header: {
            stationName: 'station',
            parameterId: 'Q',
            moduleInstanceId: 'module',
            units: 'm3/s',
            missVal: '-999',
            startDate: { date: '2026-12-20', time: '00:00:00' },
            endDate: { date: '2026-12-27', time: '00:00:00' },
            ensembleId: 'made-up',
            ensembleMemberIndex: `${member}`,
          },
          events: ['20', '27'].map((day) => ({
            date: `2026-12-${day}`,
            time: '00:00:00',
            value: `${value}`,
            flag: '0',
          })),
        })),
      },
    }),
  )
  await mount(story, { ...phone, items: [item] })
  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.3))
  await shoot(page, 'ensemble')
  await expect(entry(page, 'Forecast')).toContainText('1.00 – 4.00')
})

test('reads a vertical profile along its height', async ({ mount, page }) => {
  await mount('charts/v5/TimeSeriesChartV5/SharedElevation')
  const fingers = await useFingers(page)
  // From 0 to 100 m, with values at 0, 50 and 100
  await fingers.drag(
    [await place(page, 0.5, 0.2)],
    [await place(page, 0.5, 0.55)],
  )
  await expect(entry(page, 'Profile')).toContainText('2.00')
  await expect(entry(page, 'Profile', 1)).toContainText('12.00')
  await expect(tooltip(page)).toHaveCount(0)
  await shoot(page, 'profile')

  const box = await plotBox(page)
  const axis = (part: number) => ({
    x: box.x - 12,
    y: box.y + part * box.height,
  })
  await fingers.drag([axis(0.3)], [axis(0.6)])
  await expect(resetZoom(page)).toHaveText('Reset zoom')
  // The other profile has the same heights
  await expect(resetZoom(page, 1)).toBeVisible()
  await resetZoom(page).tap()
  await expect(resetZoom(page)).toHaveCount(0)
  await expect(resetZoom(page, 1)).toHaveCount(0)
})

test('has the tooltip for a finger in a chart without a legend', async ({
  mount,
  page,
}) => {
  await mount('charts/v5/TimeSeriesChartV5/ValueAxis')
  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.5))
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page)).toContainText('4')
})

test('has the tooltip when the legend is only a button', async ({
  mount,
  page,
}) => {
  const items = await display(page, 3)
  await mount(story, { ...phone, items, placement: 'upper left' })
  await expect(page.locator('[data-legend-more]')).toContainText('Legend')
  await expect(entry(page, 'Forecast')).toHaveCount(0)
  const fingers = await useFingers(page)
  /** Between a place and the visible part of the tooltip, in pixels */
  const distanceTo = (point: { x: number; y: number }) =>
    tooltip(page).evaluate((element, { x, y }) => {
      const box = element.getBoundingClientRect()
      const edge = Number.parseFloat(getComputedStyle(element).borderTopWidth)
      return Math.hypot(
        Math.max(box.left + edge - x, 0, x - box.right + edge),
        Math.max(box.top + edge - y, 0, y - box.bottom + edge),
      )
    }, point)
  for (const [x, y] of [
    [0.5, 0.5],
    [0.05, 0.35],
    [0.95, 0.02],
    [0.95, 0.95],
  ]) {
    const point = await place(page, x, y)
    await fingers.down(point)
    await fingers.moveTo([point], [{ x: point.x + 6, y: point.y }])
    await expect(tooltip(page)).toContainText('Forecast')
    await expect(tooltip(page)).toContainText('Upper')
    // Half the width of what a finger covers
    expect(
      await distanceTo({ x: point.x + 6, y: point.y }),
    ).toBeGreaterThanOrEqual(22)
    const box = (await tooltip(page).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    await fingers.up()
    await expect(tooltip(page)).toContainText('Upper')
  }
  await fingers.tap(await place(page, 0.5))
  await expect(tooltip(page)).toContainText('0.84')
  await shoot(page, 'A2-touch-6-folded-legend-light-390')

  // A mouse covers nothing
  const hover = await place(page, 0.2)
  await page.mouse.move(hover.x, hover.y)
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page)).not.toHaveAttribute('data-touch')
})

test('has the tooltip for a series that is not in the legend', async ({
  mount,
  page,
}) => {
  const items = await display(page, 3)
  items[2].visibleInLegend = false
  await mount(story, { ...phone, items })
  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.5))
  await expect(entry(page, 'Forecast')).toContainText('0.84')
  await expect(tooltip(page)).toContainText('4.52')
})

test('the list has the decimals and the times of the tooltip', async ({
  mount,
  page,
}) => {
  const [large, small, sparse] = await display(page, 3)
  await page.route('**/story-fews/**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('locationIds')
    const step = key === 's2' ? 24 : 1
    const at = (hour: number) => {
      const time = new Date(START + hour * HOUR).toISOString()
      return { date: time.slice(0, 10), time: time.slice(11, 19) }
    }
    return route.fulfill({
      json: {
        timeSeries: [
          {
            header: {
              stationName: key,
              parameterId: 'Q',
              moduleInstanceId: 'module',
              units: 'm3/s',
              missVal: '-999',
              startDate: at(0),
              endDate: at(HOURS),
            },
            events: Array.from({ length: HOURS / step + 1 }, (_, index) => ({
              ...at(index * step),
              value: { s0: `${index}.5`, s1: '0.003', s2: `${index}.25` }[key!],
              flag: '0',
            })),
          },
        ],
      },
    })
  })
  await mount(story, { ...phone, items: [large, small, sparse] })
  const fingers = await useFingers(page)
  // 101 hours after the start: the nearest day of the sparse series is 24 December
  await fingers.tap(await place(page, 101 / HOURS))
  await expect(entry(page, 'Hindcast')).toContainText('0')
  await expect(entry(page, 'Hindcast')).not.toContainText('0.003')
  await page.locator('[data-legend-more]').tap()
  const row = (name: string) =>
    list(page).locator('[data-legend-item]').filter({ hasText: name })
  await expect(row('Hindcast')).toContainText('0.003')
  await expect(row('Forecast')).toContainText('101.5')
  const ownTime = page.locator('[data-legend-own-time]')
  await expect(ownTime).toHaveCount(1)
  await expect(row('Upper')).toContainText('4.25')
  await expect(row('Upper').locator(ownTime)).toHaveText('24 Dec, 00:00')
  if (shots) await page.waitForTimeout(300)
  await shoot(page, 'A2-touch-7-list-own-time-light-390')
})

test('all charts that a finger has zoomed have a large reset button', async ({
  mount,
  page,
}) => {
  const items = await display(page, 3)
  const props = { ...phone, density: 'compact', items, height: '800px' }
  const component = await mount(story, { ...props, charts: 2 })
  const fingers = await useFingers(page)
  const height = (index: number) =>
    resetZoom(page, index).evaluate((button) =>
      Number.parseFloat(getComputedStyle(button, '::before').height),
    )
  const pinch = async () =>
    fingers.drag(
      [await place(page, 0.4), await place(page, 0.6)],
      [await place(page, 0.2), await place(page, 0.8)],
    )
  await pinch()
  await expect(resetZoom(page, 1)).toBeVisible()
  expect(await height(0)).toBeGreaterThanOrEqual(44)
  expect(await height(1)).toBeGreaterThanOrEqual(44)

  // Another location: a chart that was not there, and other series
  await component.update({ ...props, items: items.slice(0, 2), charts: 3 })
  await expect(resetZoom(page, 2)).toBeVisible()
  for (const index of [0, 1, 2]) {
    expect(await height(index)).toBeGreaterThanOrEqual(44)
  }

  // Then a zoom with the mouse
  await resetZoom(page, 1).tap()
  await expect(resetZoom(page)).toHaveCount(0)
  const mouse = await place(page, 0.5)
  await page.mouse.move(mouse.x, mouse.y)
  await page.keyboard.down('Shift')
  await page.mouse.wheel(0, -300)
  await page.keyboard.up('Shift')
  await expect(resetZoom(page, 1)).toBeVisible()
  expect(await height(1)).toBeLessThan(44)
})

for (const kind of ['one word', 'several words']) {
  test(`a long unit leaves room for a name of ${kind} and the value`, async ({
    mount,
    page,
  }) => {
    const unit = 'kilograms per square metre of the surface'
    const items = (await display(page)).map((item, index) => ({
      ...item,
      legend:
        kind === 'one word'
          ? names[index]
          : `${names[index]} of a place with a long name`,
    }))
    await page.route('**/story-fews/**', async (route) => {
      const at = (day: string) => ({ date: `2026-12-${day}`, time: '00:00:00' })
      const key = new URL(route.request().url()).searchParams.get(
        'locationIds',
      )!
      await route.fulfill({
        json: {
          timeSeries: [
            {
              header: {
                stationName: key,
                parameterId: 'Q',
                moduleInstanceId: 'module',
                units: unit,
                missVal: '-999',
                startDate: at('20'),
                endDate: at('27'),
              },
              events: ['20', '27'].map((day) => ({
                ...at(day),
                value: key.slice(1),
                flag: '0',
              })),
            },
          ],
        },
      })
    })
    await mount(story, { ...phone, items, width: '240px' })
    const fingers = await useFingers(page)
    await fingers.tap(await place(page, 0.3))
    const first = page.locator('button[data-legend-entry]').first()
    await expect(first).toContainText('0.00 kilog…')
    await expect(first).toHaveAccessibleName(new RegExp(`0\\.00 ${unit}`))
    await shoot(page, `long-unit-${kind}`)
    const part = first.locator('[data-legend-name]')
    const name = (await part.boundingBox())!
    expect(name.width).toBeGreaterThan(20)
    // The name is cut off at its end, before the value
    await expect(part).toHaveText(/^Fo/)
    const value = (await first.locator('[data-legend-value]').boundingBox())!
    const nameEnd = await part.evaluate((element) =>
      Math.max(
        ...[...element.parentElement!.children].map(
          (child) => child.getBoundingClientRect().right,
        ),
      ),
    )
    expect(nameEnd).toBeLessThanOrEqual(value.x + 0.5)
    const [entryBox, more] = [
      (await first.boundingBox())!,
      (await page.locator('[data-legend-more]').boundingBox())!,
    ]
    const besideEachOther = entryBox.x + entryBox.width <= more.x + 0.5
    expect(
      besideEachOther || entryBox.y + entryBox.height <= more.y + 0.5,
    ).toBe(true)
  })
}

for (const theme of ['light', 'dark']) {
  test(`images on a phone, ${theme}`, async ({ mount, page }) => {
    test.skip(!shots, 'only on request')
    const items = await display(page)
    await mount(story, { ...phone, items, theme, height: '700px', charts: 2 })
    await page.evaluate((name) => {
      document.documentElement.dataset.theme = name
      document.documentElement.dataset.density = 'touch'
    }, theme)
    const fingers = await useFingers(page)
    await fingers.tap(await place(page, 0.4))
    await expect(entry(page, 'Forecast')).toContainText('0.7')
    await shoot(page, `A2-touch-1-reading-${theme}-390`)
    await chart(page).locator('[data-legend-more]').tap()
    await expect(list(page)).toBeVisible()
    await page.waitForTimeout(300)
    await shoot(page, `A2-touch-3-list-${theme}-390`)
    await page.keyboard.press('Escape')
    await expect(list(page)).toBeHidden()
    await fingers.drag(
      [await place(page, 0.3), await place(page, 0.5)],
      [await place(page, 0.15), await place(page, 0.65)],
    )
    await expect(resetZoom(page)).toBeVisible()
    await page.waitForTimeout(300)
    await shoot(page, `A2-touch-2-zoomed-${theme}-390`)
  })
  test(`image of two times, ${theme}`, async ({ mount, page }) => {
    test.skip(!shots, 'only on request')
    const items = await display(page)
    await mount(story, {
      ...phone,
      items,
      theme,
      height: '230px',
      selected: '2026-12-21T00:00:00Z',
    })
    await page.evaluate((name) => {
      document.documentElement.dataset.theme = name
      document.documentElement.dataset.density = 'touch'
    }, theme)
    await shoot(page, `before-${theme}`)
    const fingers = await useFingers(page)
    await fingers.tap(await place(page, 0.75))
    await expect(page.locator('[data-legend-time]')).toBeVisible()
    await shoot(page, `A2-touch-4-two-times-${theme}-390`)
  })
}
