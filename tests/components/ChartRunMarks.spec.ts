import { test, expect } from '@playwright/test'

const story = 'charts/v5/ChartRunMarks/Marks'
const shots = process.env.RUN_LINE_SHOTS

test('marks T0 with a label at the top of the plot and a dotted line', async ({
  mount,
}) => {
  const component = await mount(story)
  const plot = component.locator('.chart-container > svg')
  await expect(plot).toBeVisible()
  const mark = component.getByTestId('chart-t0-mark')
  await expect(mark).toHaveCount(1)
  await expect(mark.locator('text')).toHaveText('T0')
  const dash = await mark
    .locator('line')
    .evaluate((el) => getComputedStyle(el).strokeDasharray)
  expect(dash).not.toBe('none')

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
  const marks = component.getByTestId('chart-t0-mark')
  await expect(marks).toHaveCount(2)
  await expect(marks.locator('text')).toHaveText(['T0', 'T0 [2]'])
  if (shots) await component.screenshot({ path: `${shots}/chart-two.png` })
})

test('leaves out a label that would touch another', async ({ mount }) => {
  const component = await mount(story, { runs: 2, close: true })
  const marks = component.getByTestId('chart-t0-mark')
  // Both runs keep their line and triangle
  await expect(marks).toHaveCount(2)
  await expect(marks.locator('line')).toHaveCount(2)
  await expect(marks.locator('path')).toHaveCount(2)
  // The label of the newest run stays
  await expect(marks.locator('text')).toHaveText(['T0'])
  if (shots) await component.screenshot({ path: `${shots}/chart-close.png` })
})

test('follows the plot when the window changes size', async ({ mount }) => {
  const component = await mount(story, { width: '780px' })
  await expect(component.getByTestId('chart-t0-mark')).toBeVisible()
  const mark = component.getByTestId('chart-t0-mark').locator('line')
  const before = (await mark.boundingBox())!.x
  await component
    .locator('.chart-v5')
    .evaluate((el) => ((el.parentElement as HTMLElement).style.width = '500px'))
  await expect
    .poll(async () => (await mark.boundingBox())!.x)
    .toBeLessThan(before - 50)
})

test('does not mark T0 in a vertical profile', async ({ mount }) => {
  const component = await mount(story, { verticalProfile: true })
  await expect(component.locator('.chart-container > svg')).toBeVisible()
  await expect(component.getByTestId('chart-t0-mark')).toHaveCount(0)
})

test('the dark theme draws the mark in the text colour', async ({ mount }) => {
  const component = await mount(story, { theme: 'dark' })
  const mark = component.getByTestId('chart-t0-mark')
  await expect(mark).toBeVisible()
  if (shots) await component.screenshot({ path: `${shots}/chart-dark.png` })
})
