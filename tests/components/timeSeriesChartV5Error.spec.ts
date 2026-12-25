import { test, expect } from '@playwright/test'

test('shows a message for a chart that fails and keeps the display working', async ({
  mount,
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const component = await mount('charts/v5/TimeSeriesChartV5/FailingChart')
  const charts = component.locator('.chart-v5 .chart-container > svg')
  const message = component.getByText('values that are words, not numbers')
  const brushes = component.locator('.brush-chart-container')

  await expect(message).toHaveCount(1)
  await expect(charts).toHaveCount(1)
  await expect(charts).toBeVisible()
  await expect(brushes.first()).toBeHidden()
  await expect(brushes.last()).toBeVisible()

  const button = component.getByRole('button', { name: 'Open other display' })
  await button.click()
  await expect(component.locator('output')).toHaveText('display 2')
  await expect(message).toHaveCount(0)
  await expect(charts).toHaveCount(2)
  await expect(charts.first()).toBeVisible()
  await expect(brushes.first().locator('svg')).toBeVisible()

  // A chart that showed a plot before fails in the same way
  await button.click()
  await expect(message).toHaveCount(1)
  await expect(charts).toHaveCount(1)
  expect(errors).toEqual([])
})

test('shows a chart again that fails and recovers within one frame', async ({
  mount,
}) => {
  const component = await mount('charts/v5/TimeSeriesChartV5/FailingChart')
  await component.getByRole('button', { name: 'Open other display' }).click()
  const plotWidths = () =>
    component
      .locator('.chart-container > svg > rect, .brush-container svg > rect')
      .evaluateAll((plots) =>
        plots.map((plot) => Number(plot.getAttribute('width'))),
      )
  // Two charts with a brush each
  await expect
    .poll(async () => (await plotWidths()).filter((width) => width > 100))
    .toHaveLength(4)
  const widths = await plotWidths()

  await component
    .getByRole('button', { name: 'Switch within one frame' })
    .click()

  await expect(component.locator('output')).toHaveText('display 2')
  await expect.poll(plotWidths).toEqual(widths)
})
