import { expect, test } from '@playwright/test'
import {
  display,
  entries,
  getBars,
  getSettledPlot,
  getSteps,
  hourly,
  outlines,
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
    await mount(story, { items })
    await expect(outlines(page)).toHaveCount(1)
    await expect.poll(async () => (await getBars(page)).length).toBe(6)
    const plot = await getSettledPlot(page)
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
    const highest = Math.max(...filled.map(({ height }) => height))
    expect(highest / plot.height).toBeGreaterThan(0.7)
    await shoot(page, `equal-${inverted ? 'reversed' : 'normal'}`)
  })
}

test('missing and negative values', async ({ mount, page }) => {
  const items = await display(page, [
    { ...run1, values: { 10: 1, 20: 2, 30: 1, 40: 2, 50: 1, 60: -1 } },
    { ...run2, values: { 40: 1, 50: null, 60: -1, 70: 2 } },
  ])
  await mount(story, { items })
  await expect(outlines(page)).toHaveCount(1)
  // The first one has no width
  await expect.poll(async () => (await getBars(page)).length).toBe(6)
  await getSettledPlot(page)
  const filled = await getBars(page)
  const steps = await getSteps(page)
  const wide = steps.filter(({ from, to }) => to - from > 1)
  // The first one starts where a bar of the other run ends
  expect(wide).toHaveLength(3)
  const [first, second, last] = wide
  const negative = filled.at(-1)!
  expect(second.y).toBeCloseTo(negative.top + negative.height, 1)
  for (const { from, to } of [first, last]) {
    expect(to - from).toBeCloseTo(second.to - second.from, 1)
  }
  expect(first.y).toBeLessThan(negative.top)
  expect(last.y).toBeLessThan(first.y)
})

test('the legend and the tooltip have the value of each run', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { ...run1, values: hourly({ 84: 1.5 }) },
    { ...run2, values: hourly({ 84: 1.25 }) },
    // Next to the other bars of its run
    {
      ...run2,
      name: 'Snow [2]',
      color: '#8e24aa',
      values: hourly({ 84: 0.75 }),
    },
  ])
  const component = await mount(story, {
    items,
    height: '240px',
    selected: '2026-12-23T11:45:00Z',
  })
  await expect(entries(page)).toHaveCount(3)
  await expect(entries(page).nth(0)).toHaveAccessibleName(/^Rain \[1\] 1\.50/)
  await expect(entries(page).nth(1)).toHaveAccessibleName(/^Rain \[2\] 1\.25/)
  await expect(entries(page).nth(2)).toHaveAccessibleName(/^Snow \[2\] 0\.75/)
  // Filled, and a line over a light area
  await expect(entries(page).nth(0).locator('svg line')).toHaveCount(0)
  await expect(entries(page).nth(1).locator('svg line')).toHaveCount(1)
  await expect(
    entries(page).nth(1).locator('svg rect').first(),
  ).toHaveAttribute('fill-opacity', '0.12')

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

  // The room of the rain is free when it is hidden in both runs. Next to it the
  // snow has 0.36 of the interval, as an outline needs some room at each side.
  await page.mouse.move(0, 0)
  const getSnow = async () => {
    const steps = await getSteps(page, 1)
    const zero = Math.max(...steps.map(({ y }) => y))
    const top = steps.find(({ y }) => y < zero - 1)!
    return { width: top.to - top.from, height: zero - top.y }
  }
  const snow = await getSnow()
  const [bar] = await getBars(page)
  expect(snow.height / bar.height).toBeCloseTo(0.75 / 1.5, 1)
  await entries(page).nth(0).click()
  await entries(page).nth(1).click()
  await expect(entries(page).nth(1)).toHaveAttribute('aria-pressed', 'false')
  await expect
    .poll(async () => (await getSnow()).width / snow.width)
    .toBeCloseTo(1 / 0.36, 1)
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
  // A plot that is resized during a drag drops the drag
  const plot = await getSettledPlot(page)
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
    await expect(outlines(page)).toHaveCount(2)
    await expect.poll(async () => (await getBars(page)).length).toBe(4)
    await getSettledPlot(page)
    const heights = (await getBars(page)).map(({ height }) => height)
    const pixels = heights[1] / 0.8
    for (const [index, highest] of [1, 1.2].entries()) {
      const levels = (await getSteps(page, index)).map(({ y }) => y)
      const height = Math.max(...levels) - Math.min(...levels)
      expect(height / pixels).toBeCloseTo(highest, 1)
    }
    await shoot(page, `measured-${theme}`)
  }
})

test('dense bars of two runs have no halo', async ({ mount, page }) => {
  const items = await display(page, [
    { ...run1, values: quarters(0, 3) },
    { ...run2, values: quarters(2, 2.4) },
  ])
  const same = items.map((item) => ({ ...item, color: run1.color }))
  for (const theme of ['light', 'dark']) {
    for (const [name, shown] of Object.entries({ two: items, same })) {
      await mount(story, { items: shown, theme })
      await expect(outlines(page)).toHaveCount(1)
      await expect(
        page.locator('.chart-container [data-part="control-halo"]'),
      ).toHaveAttribute('d', '')
      await shoot(page, `dense-${name}-${theme}`)
    }
  }
})
