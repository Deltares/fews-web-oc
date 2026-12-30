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
  const before = await plotBox(page)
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
  const before = await plotBox(page)
  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.75))
  await expect(entry(page, 'Forecast')).toContainText('1.3')
  await expect(time).toHaveText('25 Dec, 06:00')
  // Both are in the plot
  await expect(line(page)).toBeVisible()
  await expect(page.locator('[data-cross-section-callout] text')).toContainText(
    '21 Dec 2026',
  )
  expect(await plotBox(page)).toEqual(before)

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
    const before = await plotBox(page)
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
  await resetZoom(page).tap()
  await expect(resetZoom(page)).toHaveCount(0)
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
