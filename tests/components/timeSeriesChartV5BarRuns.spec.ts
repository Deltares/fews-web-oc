import { expect, test, type Page } from '@playwright/test'

const story = 'charts/v5/ChartLegendV5/DisplayLegend'
const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 20)
const PERIOD_HOURS = 168
const shots = process.env.BAR_RUNS_SHOTS

interface RainSeries {
  name: string
  /** Undefined for a series without a run */
  run?: string
  color: string
  /** By hour after the start of the period; null is a missing value */
  values: Record<number, number | null>
}

const at = (hour: number) => {
  const iso = new Date(START + hour * HOUR).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

async function display(page: Page, series: RainSeries[], inverted = false) {
  await page.route('**/story-fews/**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('locationIds')!
    const { values } = series[Number(key.slice(1))]
    return route.fulfill({
      json: {
        timeSeries: [
          {
            header: {
              stationName: key,
              parameterId: 'P',
              moduleInstanceId: 'module',
              units: 'mm',
              missVal: '-999',
              startDate: at(0),
              endDate: at(PERIOD_HOURS),
            },
            events: Object.entries(values).map(([hour, value]) => ({
              ...at(Number(hour)),
              value: `${value ?? -999}`,
              flag: '0',
            })),
          },
        ],
      },
    })
  })
  return series.map(({ name, run, color }, index) => ({
    request: `s${index}`,
    legend: name,
    taskRunId: run,
    type: 'line',
    lineStyle: 'bar',
    color,
    inverted,
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    yAxis: { axisPosition: 'left', axisLabel: 'Rain' },
  }))
}

/** Each hour of the period, zero where nothing else is given */
const hourly = (values: Record<number, number | null>) =>
  Object.fromEntries(
    Array.from({ length: PERIOD_HOURS + 1 }, (_, hour) => [
      hour,
      hour in values ? values[hour] : 0,
    ]),
  )

const bars = (page: Page) =>
  page.locator('.chart-container [data-mark="bar-segment"]')
const outlines = (page: Page) =>
  page.locator('.chart-container [data-mark="ensemble"] [data-part="control"]')
const entries = (page: Page) =>
  page.locator('.chart-legend button[data-legend-entry]')
const rows = (page: Page) => page.locator('[data-tooltip-entry]')

/** Where the filled bars end and start, by the hour of their end */
const getBars = (page: Page) =>
  bars(page).evaluateAll((all) =>
    all
      .map((bar) => ({
        top: Number(bar.getAttribute('y')),
        height: Number(bar.getAttribute('height')),
        x: Number(bar.getAttribute('x')) + Number(bar.getAttribute('width')),
      }))
      .filter(({ height }) => height > 0.01),
  )

/** The levels of the flat parts of an outline, from left to right */
async function getSteps(page: Page, index = 0) {
  const d = (await outlines(page).nth(index).getAttribute('d'))!
  const points = [...d.matchAll(/([ML])([-\d.e]+),([-\d.e]+)/g)].map(
    ([, command, x, y]) => ({ command, x: Number(x), y: Number(y) }),
  )
  return points.flatMap((point, i) => {
    const next = points[i + 1]
    return next?.command === 'L' && next.y === point.y && next.x > point.x
      ? [{ from: point.x, to: next.x, y: point.y }]
      : []
  })
}

async function shoot(page: Page, name: string) {
  if (!shots) return
  await page.waitForTimeout(250)
  await page
    .getByTestId('ui-frame')
    .screenshot({ path: `${shots}/${name}.png` })
}

const storm = { 60: 0.4, 61: 0.9, 62: 1.5, 63: 1.5, 64: 0.7, 65: 0.2 }
const run1 = { name: 'Rain [1]', run: 'run-1', color: '#1565c0' }
const run2 = { name: 'Rain [2]', run: 'run-2', color: '#e65100' }

for (const inverted of [false, true]) {
  test(`equal bars of two runs have the same height, reversed: ${inverted}`, async ({
    mount,
    page,
  }) => {
    const items = await display(
      page,
      [
        { ...run1, values: hourly(storm) },
        { ...run2, values: hourly(storm) },
      ],
      inverted,
    )
    await mount(story, { items })
    await expect(outlines(page)).toHaveCount(1)
    await expect.poll(async () => (await getBars(page)).length).toBe(6)
    const filled = await getBars(page)
    const steps = await getSteps(page)
    const zero = steps[0].y
    const outlined = steps.filter(({ y }) => Math.abs(y - zero) > 0.01)
    expect(outlined).toHaveLength(6)
    for (const [index, { top, height }] of filled.entries()) {
      const end = inverted ? top + height : top
      expect(outlined[index].y).toBeCloseTo(end, 1)
      expect(Math.abs(outlined[index].y - zero)).toBeCloseTo(height, 1)
      // Down from the top of a reversed axis
      expect(outlined[index].y > zero).toBe(inverted)
    }
    // The axis is for 1.5 mm, not for 3 mm
    const plot = (await page
      .locator('.chart-container > svg > rect:not([data-layer])')
      .boundingBox())!
    const highest = Math.max(...filled.map(({ height }) => height))
    expect(highest / plot.height).toBeGreaterThan(0.7)
    await shoot(page, `equal-${inverted ? 'reversed' : 'normal'}`)
  })
}

test('missing and negative values, and a series without a run', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { name: 'Measured', color: '#2e7d32', values: { 10: 1, 20: 2, 30: 1 } },
    { ...run1, values: { 40: 2, 50: 1, 60: -1 } },
    { ...run2, values: { 40: 1, 50: null, 60: -1, 70: 2 } },
  ])
  await mount(story, { items })
  await expect(outlines(page)).toHaveCount(1)
  // The first bar of the measurements has no width
  await expect.poll(async () => (await getBars(page)).length).toBe(6)
  const filled = await getBars(page)
  const steps = await getSteps(page)
  const wide = steps.filter(({ from, to }) => to - from > 1)
  expect(wide).toHaveLength(2)
  const negative = filled.at(-1)!
  expect(wide[0].y).toBeCloseTo(negative.top + negative.height, 1)
  expect(wide[0].to - wide[0].from).toBeCloseTo(wide[1].to - wide[1].from, 1)
  expect(wide[1].y).toBeLessThan(negative.top)
})

test('the legend and the tooltip have the value of each run', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { ...run1, values: hourly({ 84: 1.5 }) },
    { ...run2, values: hourly({ 84: 1.25 }) },
    // On top of the other bars of its run
    { ...run2, name: 'Snow [2]', color: '#8e24aa', values: hourly({ 84: 2 }) },
  ])
  const component = await mount(story, {
    items,
    height: '240px',
    selected: '2026-12-23T11:45:00Z',
  })
  await expect(entries(page)).toHaveCount(3)
  await expect(entries(page).nth(0)).toHaveAccessibleName(/^Rain \[1\] 1\.50/)
  await expect(entries(page).nth(1)).toHaveAccessibleName(/^Rain \[2\] 1\.25/)
  await expect(entries(page).nth(2)).toHaveAccessibleName(/^Snow \[2\] 2\.00/)
  // Filled, and a line over a light area
  await expect(entries(page).nth(0).locator('svg line')).toHaveCount(0)
  await expect(entries(page).nth(1).locator('svg line')).toHaveCount(1)
  await expect(
    entries(page).nth(1).locator('svg rect').first(),
  ).toHaveAttribute('fill-opacity', '0.12')

  const plot = (await page
    .locator('.chart-container > svg > rect:not([data-layer])')
    .boundingBox())!
  await page.mouse.move(
    plot.x + (plot.width * 83.5) / PERIOD_HOURS,
    plot.y + 40,
  )
  await expect(rows(page)).toHaveCount(3)
  await expect(rows(page).nth(0)).toContainText(/Rain \[1\].*1\.50? mm/)
  await expect(rows(page).nth(1)).toContainText(/Rain \[2\].*1\.25? mm/)
  await expect(rows(page).nth(2)).toContainText(/Snow \[2\].*2(\.00?)? mm/)
  await shoot(page, 'legend-tooltip')

  // Hidden, so what was on top of it starts at zero
  await page.mouse.move(0, 0)
  const getTop = async () =>
    Math.min(...(await getSteps(page, 1)).map(({ y }) => y))
  await expect(outlines(page)).toHaveCount(2)
  await entries(page).nth(1).click()
  await expect(entries(page).nth(1)).toHaveAttribute('aria-pressed', 'false')
  await expect
    .poll(async () => {
      const [bar] = await getBars(page)
      const zero = bar.top + bar.height
      return (zero - (await getTop())) / bar.height
    })
    .toBeCloseTo(2 / 1.5, 1)
  await entries(page).nth(1).click()
  await expect
    .poll(async () => {
      const [bar] = await getBars(page)
      const zero = bar.top + bar.height
      return (zero - (await getTop())) / bar.height
    })
    .toBeCloseTo(3.25 / 1.5, 1)
  await component.unmount()
})

test('a run stays an outline when the chart is zoomed', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { ...run1, values: hourly(storm) },
    { ...run2, values: hourly({ 61: 0.6, 62: 1.1, 63: 1.9, 64: 1.2 }) },
  ])
  await mount(story, { items })
  await expect(outlines(page)).toHaveCount(1)
  await shoot(page, 'narrow')
  const plot = (await page
    .locator('.chart-container > svg > rect:not([data-layer])')
    .boundingBox())!
  const x = (hour: number) => plot.x + (plot.width * hour) / PERIOD_HOURS
  await page.mouse.move(x(48), plot.y + 100)
  await page.mouse.down()
  await page.mouse.move(x(76), plot.y + 100, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: /Reset zoom/ })).toBeVisible()
  await page.mouse.move(0, 0)
  await expect
    .poll(async () =>
      Math.max(...(await getSteps(page)).map(({ from, to }) => to - from)),
    )
    .toBeGreaterThan(15)
  await shoot(page, 'zoomed')
})
