import { test, expect } from '@playwright/test'

const story = 'charts/v5/ChartRunMarks/Marks'
const shots = process.env.RUN_LINE_SHOTS

test('marks T0 with a label at the top of the plot and a dotted line inside the plot SVG', async ({
  mount,
}) => {
  const component = await mount(story)
  const plot = component.locator('.chart-container > svg')
  await expect(plot).toBeVisible()
  const mark = plot.locator('[data-time-marker]')
  const label = plot.locator('[data-time-marker-label]')
  await expect(mark).toHaveCount(1)
  await expect(label).toHaveText('T0')
  const dash = await mark
    .locator('line')
    .evaluate((el) => getComputedStyle(el).strokeDasharray)
  expect(dash).not.toBe('none')

  // T0 is inside the plot SVG with a resolved fallback colour for exported images
  const stroke = await mark.locator('line').getAttribute('stroke')
  expect(stroke).toMatch(/^var\(--fews-chart-time-marker-color,\s*.+\)$/)
  expect(stroke).not.toContain('var(--ui-on-surface)')

  // T0 is halfway the period of four days
  const chart = (await plot.boundingBox())!
  const line = (await mark.locator('line').boundingBox())!
  const x = line.x + line.width / 2
  expect(x).toBeGreaterThan(chart.x + chart.width * 0.4)
  expect(x).toBeLessThan(chart.x + chart.width * 0.6)
  expect(line.height).toBeGreaterThan(chart.height * 0.5)
  if (shots) await component.screenshot({ path: `${shots}/chart.png` })
})

test('marks each shown run and leaves out a T0 outside the period', async ({
  mount,
}) => {
  const component = await mount(story, { runs: 3 })
  const plot = component.locator('.chart-container > svg')
  const marks = plot.locator('[data-time-marker]')
  const labels = plot.locator('[data-time-marker-label]')
  await expect(marks).toHaveCount(2)
  await expect(labels).toHaveText(['T0', 'T0 [2]'])
  if (shots) await component.screenshot({ path: `${shots}/chart-two.png` })
})

test('keeps non-overlapping labels when two runs are close', async ({
  mount,
}) => {
  const component = await mount(story, { runs: 2, close: true })
  const plot = component.locator('.chart-container > svg')
  const marks = plot.locator('[data-time-marker]')
  const labels = plot.locator('[data-time-marker-label]')
  // Both runs keep their line and triangle
  await expect(marks).toHaveCount(2)
  await expect(marks.locator('line')).toHaveCount(2)
  await expect(marks.locator('polygon')).toHaveCount(2)
  // The label of the newest run stays; any placed labels do not overlap
  await expect(labels.first()).toHaveText('T0')
  const boxes = await labels.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()),
  )
  if (boxes.length === 2) {
    const separated =
      boxes[0].right <= boxes[1].left ||
      boxes[1].right <= boxes[0].left ||
      boxes[0].bottom <= boxes[1].top ||
      boxes[1].bottom <= boxes[0].top
    expect(separated).toBe(true)
  }
  if (shots) await component.screenshot({ path: `${shots}/chart-close.png` })
})

test('follows the plot when the window changes size', async ({ mount }) => {
  const component = await mount(story, { width: '780px' })
  const marker = component.locator('.chart-container > svg [data-time-marker]')
  const line = marker.locator('line')
  await expect(marker).toBeVisible()
  const before = (await line.boundingBox())!.x
  await component
    .locator('.chart-v5')
    .evaluate((el) => ((el.parentElement as HTMLElement).style.width = '500px'))
  await expect
    .poll(async () => (await line.boundingBox())!.x)
    .toBeLessThan(before - 50)
})

test('does not mark T0 in a vertical profile', async ({ mount }) => {
  const component = await mount(story, { verticalProfile: true })
  await expect(component.locator('.chart-container > svg')).toBeVisible()
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(0)
})

test('the dark theme draws the mark in the text colour', async ({ mount }) => {
  const component = await mount(story, { theme: 'dark' })
  const plot = component.locator('.chart-container > svg')
  const mark = plot.locator('[data-time-marker]')
  await expect(mark).toBeVisible()
  const fill = await mark
    .locator('polygon')
    .evaluate((el) => getComputedStyle(el).fill)
  expect(fill).toBe('rgb(255, 255, 255)')
  if (shots) await component.screenshot({ path: `${shots}/chart-dark.png` })
})
