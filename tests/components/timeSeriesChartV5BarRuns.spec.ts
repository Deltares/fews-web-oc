import { expect, test } from '@playwright/test'
import {
  display,
  entries,
  getAllBars,
  getBarImages,
  getBars,
  getLightBars,
  getPaintedColumns,
  getSettledPlot,
  hourly,
  PERIOD_HOURS,
  quarters,
  rows,
  shoot,
  story,
} from './barCharts'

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
    await mount(story, {
      items,
      period: ['2026-12-22T06:00:00Z', '2026-12-22T22:00:00Z'],
    })
    await expect.poll(async () => (await getBars(page)).length).toBe(6)
    const plot = await getSettledPlot(page)
    const solid = await getBars(page)
    const light = await getLightBars(page)
    expect(light).toHaveLength(6)
    for (const [index, bar] of solid.entries()) {
      expect(light[index].top).toBeCloseTo(bar.top, 1)
      expect(light[index].height).toBeCloseTo(bar.height, 1)
      // Within it, so that both sides are visible
      const { x, width } = light[index]
      expect(x).toBeGreaterThan(bar.x + 1)
      expect(x + width).toBeLessThan(bar.x + bar.width - 1)
    }
    // The axis is for 1.5 mm, not for 3 mm
    const highest = Math.max(...solid.map(({ height }) => height))
    expect(highest / plot.height).toBeGreaterThan(0.7)
    await shoot(page, `equal-${inverted ? 'reversed' : 'normal'}`)
  })
}

test('a hindcast and its forecast are one bar at T0 when they are equal', async ({
  mount,
  page,
}) => {
  const getItems = (forecast: number) => [
    {
      ...run1,
      name: 'Hindcast [1]',
      values: { 58: 1, 59: 1, 60: 1, 61: 1, 62: 1 },
    },
    {
      ...run1,
      name: 'Forecast [1]',
      values: { 62: forecast, 63: 2, 64: 2, 65: 2 },
    },
    { ...run2, values: hourly({ 60: 1.5, 61: 1.5, 62: 1.5, 63: 1.5 }) },
  ]
  const period = ['2026-12-22T06:00:00Z', '2026-12-22T22:00:00Z']
  for (const forecast of [2, 1]) {
    await page.unroute('**/story-fews/**')
    const items = await display(page, getItems(forecast))
    const component = await mount(story, { items, period })
    // The first bar of the hindcast has a width from the other run
    await expect
      .poll(async () => (await getBars(page)).length)
      .toBe(forecast === 1 ? 8 : 9)
    const plot = await getSettledPlot(page)
    const bars = (await getBars(page)).toSorted((a, b) => a.x - b.x)
    if (forecast === 1) {
      for (const { width } of bars) expect(width).toBeCloseTo(bars[0].width, 0)
    } else {
      // Else both are visible, next to each other
      const [hindcast, next] = bars.slice(4, 6)
      expect(hindcast.width).toBeCloseTo(next.width, 0)
      expect(hindcast.width).toBeLessThan(bars[0].width / 2)
      expect(next.x).toBeGreaterThanOrEqual(hindcast.x + hindcast.width - 0.1)
      expect(next.height).toBeCloseTo(2 * hindcast.height, 0)
    }
    await page.mouse.move(plot.x + (plot.width * 7.5) / 16, plot.y + 40)
    await expect(rows(page)).toHaveCount(3)
    await expect(rows(page).nth(0)).toContainText('1 mm')
    await expect(rows(page).nth(1)).toContainText(`${forecast} mm`)
    await shoot(page, `t0-${forecast}`)
    await component.unmount()
  }
})

test('missing and negative values', async ({ mount, page }) => {
  const items = await display(page, [
    { ...run1, values: { 10: 1, 20: 2, 30: 1, 40: 2, 50: 1, 60: -1 } },
    { ...run2, values: { 40: 1, 50: null, 60: -1, 70: 2 } },
  ])
  await mount(story, { items })
  // The first one has no width
  await expect.poll(async () => (await getBars(page)).length).toBe(6)
  await getSettledPlot(page)
  const solid = await getBars(page)
  // The first one starts where a bar of the other run ends
  const light = await getLightBars(page)
  expect(light).toHaveLength(3)
  const [first, second, last] = light
  const negative = solid.at(-1)!
  expect(second.top).toBeCloseTo(negative.top, 1)
  expect(second.height).toBeCloseTo(negative.height, 1)
  expect(first.width).toBeCloseTo(second.width, 1)
  // Also where it is alone
  expect(last.width).toBeCloseTo(second.width, 1)
  expect(first.top + first.height).toBeCloseTo(second.top, 1)
  expect(last.height).toBeCloseTo(2 * first.height, 1)
})

test('the legend and the tooltip have the value and the look of each run', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { ...run1, values: hourly({ 84: 1.5 }) },
    { ...run2, values: hourly({ 84: 1.25 }) },
    {
      ...run2,
      name: 'Snow [2]',
      color: '#8e24aa',
      values: hourly({ 84: 0.75 }),
    },
  ])
  await mount(story, {
    items,
    height: '240px',
    selected: '2026-12-23T11:45:00Z',
  })
  await expect(entries(page)).toHaveCount(3)
  await expect(entries(page).nth(0)).toHaveAccessibleName(/^Rain \[1\] 1\.50/)
  await expect(entries(page).nth(1)).toHaveAccessibleName(/^Rain \[2\] 1\.25/)
  await expect(entries(page).nth(2)).toHaveAccessibleName(/^Snow \[2\] 0\.75/)

  const plot = await getSettledPlot(page)
  await page.mouse.move(
    plot.x + (plot.width * 83.5) / PERIOD_HOURS,
    plot.y + 40,
  )
  await expect(rows(page)).toHaveCount(3)
  await expect(rows(page).nth(0)).toContainText(/Rain \[1\].*1\.50? mm/)
  await expect(rows(page).nth(1)).toContainText(/Rain \[2\].*1\.25? mm/)
  await expect(rows(page).nth(2)).toContainText(/Snow \[2\]\s*0\.75 mm/)
  await shoot(page, 'legend-tooltip')

  // A small bar as in the plot, and not a line as of a line series
  for (const [index, color] of [
    'rgba(230, 81, 0, 1)',
    'rgba(142, 36, 170, 1)',
  ].entries())
    for (const place of [entries(page), rows(page)]) {
      const symbol = place
        .nth(index + 1)
        .locator('svg')
        .first()
      await expect(symbol.locator('line, path')).toHaveCount(0)
      const box = symbol.locator('rect').last()
      await expect(box).toHaveAttribute('fill-opacity', '0.35')
      await expect(box).toHaveAttribute('fill', color)
      await expect(box).toHaveAttribute('stroke', color)
    }
  const solid = entries(page).nth(0).locator('svg rect').last()
  await expect(solid).toHaveAttribute('fill-opacity', '1')
  // Also when it is switched off
  await page.mouse.move(0, 0)
  await entries(page).nth(1).click()
  await expect(entries(page).nth(1)).toHaveAttribute('aria-pressed', 'false')
  await expect(entries(page).nth(1).locator('svg rect').last()).toHaveAttribute(
    'fill-opacity',
    '0.35',
  )
})

test('the runs are over each other, before and after a zoom', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { ...run1, values: quarters(0, 3) },
    { ...run2, values: quarters(2, 2.4) },
  ])
  await mount(story, { items })
  await expect.poll(async () => (await getBars(page)).length).toBeGreaterThan(9)
  await shoot(page, 'narrow')
  // A plot that is resized during a drag drops the drag
  const plot = await getSettledPlot(page)
  // Many narrow bars are one image, as thousands of shapes are slow
  expect(await getBarImages(page)).toEqual([true])
  expect(await getLightBars(page)).toEqual([])
  const symbol = entries(page).nth(1).locator('svg rect').last()
  await expect(symbol).toHaveAttribute('fill-opacity', '0.35')
  await expect(symbol).toHaveAttribute('stroke-width', '1')
  await page.mouse.move(plot.x + plot.width / 2, plot.y + 100)
  const inTooltip = rows(page).nth(1).locator('svg rect').last()
  await expect(inTooltip).toHaveAttribute('stroke-width', '1')
  await page.mouse.move(0, 0)

  const x = (hour: number) => plot.x + (plot.width * hour) / PERIOD_HOURS
  await page.mouse.move(x(6), plot.y + 100)
  await page.mouse.down()
  await page.mouse.move(x(18), plot.y + 100, { steps: 5 })
  await page.mouse.up()
  const reset = page.getByRole('button', { name: /Reset zoom/ })
  await expect(reset).toBeVisible()
  await page.mouse.move(0, 0)
  await expect
    .poll(async () => (await getLightBars(page)).length)
    .toBeGreaterThan(9)
  expect(await getBarImages(page)).toEqual([])
  const solid = await getBars(page)
  const light = await getLightBars(page)
  // Each one is within a bar of the first run, or alone
  const within = light.filter((bar) =>
    solid.some(
      ({ x, width }) => bar.x >= x && bar.x + bar.width <= x + width + 0.1,
    ),
  )
  expect(within.length).toBeGreaterThan(5)
  const beside = light.filter((bar) =>
    solid.some(
      ({ x, width }) =>
        bar.x < x + width - 0.1 &&
        bar.x + bar.width > x + 0.1 &&
        !within.includes(bar),
    ),
  )
  expect(beside).toEqual([])
  await shoot(page, 'zoomed')
  await reset.click()
  await expect.poll(() => getBarImages(page)).toEqual([true])
})

for (const [name, lowest] of [
  ['at the bottom', 0],
  ['inside the plot', -2],
] as const) {
  test(`narrow bars have no line along zero ${name}`, async ({
    mount,
    page,
  }) => {
    // Rain in the first day, and none after that
    const values = Object.fromEntries(
      Object.entries(quarters(0, 3)).map(([hour, value]) => {
        if (Number(hour) > 24) return [hour, 0]
        return [hour, Number(hour) > 12 ? lowest : value]
      }),
    )
    const items = await display(page, [
      { ...run1, values },
      { ...run2, values },
    ])
    await mount(story, { items })
    await expect
      .poll(async () => (await getPaintedColumns(page, 0, 24))[0])
      .toBeGreaterThan(9)
    await getSettledPlot(page)
    await shoot(page, `zero-${lowest}`)
    expect(await getPaintedColumns(page, 30, PERIOD_HOURS)).toEqual([0])
  })
}

test('hiding a run never changes the look of another one', async ({
  mount,
  page,
}) => {
  const run3 = { name: 'Rain [3]', run: 'run-3', color: '#2e7d32' }
  // Of 168 hours or of 16; for narrower ones see the unit test of the look
  for (const period of [
    undefined,
    ['2026-12-22T06:00:00Z', '2026-12-22T22:00:00Z'],
  ]) {
    await page.unroute('**/story-fews/**')
    const items = await display(
      page,
      [run1, run2, run3].map((run) => ({ ...run, values: hourly(storm) })),
    )
    const component = await mount(story, { items, period })
    await expect(entries(page)).toHaveCount(3)
    const getLooks = async () =>
      [
        ...new Set(
          (await getAllBars(page)).map(({ color, opacity }) =>
            [color, opacity].join(),
          ),
        ),
      ].toSorted()
    await expect.poll(async () => (await getLooks()).length).toBe(3)
    const looks = await getLooks()
    for (const index of [0, 1]) {
      await entries(page).nth(index).click()
      await expect.poll(async () => (await getLooks()).length).toBe(2 - index)
      for (const look of await getLooks()) expect(looks).toContain(look)
    }
    await component.unmount()
  }
})

test('measurements and two runs each start at zero', async ({
  mount,
  page,
}) => {
  const series = [
    {
      name: 'Measured',
      color: '#2e7d32',
      values: hourly({ 60: 0.3, 61: 0.8, 62: 0.8, 63: 0.5 }),
    },
    { ...run1, values: hourly({ 61: 0.5, 62: 1, 63: 0.9, 64: 0.4 }) },
    { ...run2, values: hourly({ 61: 0.6, 62: 1.2, 63: 0.7, 64: 0.7 }) },
  ]
  const items = await display(page, series)
  const period = ['2026-12-22T06:00:00Z', '2026-12-22T22:00:00Z']
  for (const theme of ['light', 'dark']) {
    await mount(story, { items, theme, period })
    await expect.poll(async () => (await getBars(page)).length).toBe(8)
    await getSettledPlot(page)
    const all = await getAllBars(page)
    expect(all).toHaveLength(12)
    const bottoms = all.map(({ top, height }) => top + height)
    expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThan(0.1)
    const pixels = all[1].height / 0.8
    expect(all[5].height / pixels).toBeCloseTo(1, 1)
    expect(all[9].height / pixels).toBeCloseTo(1.2, 1)
    await shoot(page, `measured-${theme}`)
  }
})
