import { expect, test, type Locator } from '@playwright/test'

const story = 'charts/v5/TimeSeriesChartV5/ChartStates'

const plotSvg = (chart: Locator) => chart.locator('svg.fews-chart')

const heights = (charts: Locator) =>
  charts.evaluateAll((elements) =>
    elements.map((element) =>
      Math.round(element.getBoundingClientRect().height),
    ),
  )

test('a chart without values says so, without numbers on the value axis', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'noValues' })
  const charts = component.locator('.chart-v5')
  const empty = charts.first()

  await expect(
    empty.getByText('No values from 3 to 22 May 2026.'),
  ).toBeVisible()
  await expect(empty.getByText('Level at a station')).toBeVisible()
  await expect(empty.getByText('Level first')).toBeVisible()
  // The dates stay, the value axis has no numbers
  await expect(plotSvg(empty)).toContainText('May')
  await expect(plotSvg(empty)).not.toContainText('1.0')
  await expect(plotSvg(charts.nth(1))).toContainText('Water level')

  // The other chart gets the room
  await expect.poll(async () => (await heights(charts))[0]).toBeLessThan(250)
  await expect.poll(async () => (await heights(charts))[1]).toBeGreaterThan(400)
})

test('a chart that could not be loaded can be tried again', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'failed' })
  const chart = component.locator('.chart-v5').first()

  await expect(chart.getByText('The values could not be loaded.')).toBeVisible()
  await expect(chart.locator('.chart-container')).toBeHidden()
  await chart.getByRole('button', { name: 'Try again' }).click()
  await expect(component.getByTestId('action')).toHaveText('retry first')
})

test('a failed request next to loaded values keeps the plot', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'partly' })
  const chart = component.locator('.chart-v5').first()

  await expect(
    chart.getByText('Some values could not be loaded.'),
  ).toBeVisible()
  await expect(chart.locator('.chart-container > svg')).toBeVisible()
  await chart.getByRole('button', { name: 'Try again' }).click()
  await expect(component.getByTestId('action')).toHaveText('retry other')
})

test('a chart of words says why and offers the table', async ({ mount }) => {
  const component = await mount(story, { kind: 'words' })
  const chart = component.locator('.chart-v5').first()

  await expect(chart).toContainText('values that are words, not numbers')
  await chart.getByRole('button', { name: 'Show as table' }).click()
  await expect(component.getByTestId('action')).toHaveText('table')
})

test('says nothing while the first load runs and keeps the height', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'loading' })
  const charts = component.locator('.chart-v5')

  await expect(charts.first().locator('.chart-container > svg')).toBeVisible()
  await expect(component.locator('.chart-state-message')).toHaveCount(0)
  await expect
    .poll(async () => {
      const [first, second] = await heights(charts)
      return first === second
    })
    .toBe(true)
})

test('a zoomed chart shows the period and resets the zoom', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { kind: 'loading' })
  const chart = component.locator('.chart-v5').nth(1)
  const plot = chart.locator('.chart-container > svg > rect:not([data-layer])')
  const reset = chart.getByRole('button', { name: /^Reset zoom, showing/ })
  await expect(plot).toBeVisible()
  await expect(reset).toHaveCount(0)

  const box = (await plot.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * 0.25, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, y, { steps: 5 })
  await page.mouse.up()

  await expect(reset).toBeVisible()
  await expect(reset).toContainText(/May.*–.*May/)
  // Inside the plot, so below the labels above it
  const button = (await reset.boundingBox())!
  const zoomedPlot = (await plot.boundingBox())!
  expect(button.y).toBeGreaterThanOrEqual(zoomedPlot.y)
  expect(button.x + button.width).toBeLessThanOrEqual(
    zoomedPlot.x + zoomedPlot.width,
  )
  await reset.press('Enter')
  await expect(reset).toHaveCount(0)
  await expect(chart).toBeFocused()
})

test('uses German texts', async ({ mount }) => {
  const component = await mount(story, { kind: 'noValues', locale: 'de' })
  await expect(
    component.getByText('Keine Werte vom 3. Mai bis 22. Mai 2026.'),
  ).toBeVisible()
})

test('a chart of values against values has no times or internal names', async ({
  mount,
}) => {
  const component = await mount('charts/v5/TimeSeriesChartV5/ValueAxis')
  const svg = component.locator('svg.fews-chart')

  await expect(svg).toContainText('Level upstream')
  await expect(component).not.toContainText('1970')
  await expect(component).not.toContainText('.001')
  await expect(component).not.toContainText('points')
  await expect(svg).toContainText('2.5')
})

for (const kind of ['noValues', 'unreliable', 'failed', 'words']) {
  test(`a single chart keeps its height when it is ${kind}`, async ({
    mount,
  }) => {
    const component = await mount(story, { kind, single: true })
    const chart = component.locator('.chart-v5')
    const message = chart.locator('.chart-state-message')

    await expect(message).toBeVisible()
    // As high as with a plot in a panel of 700px
    await expect.poll(async () => (await heights(chart))[0]).toBe(700)
    const box = (await message.boundingBox())!
    const chartBox = (await chart.boundingBox())!
    const middle = box.y + box.height / 2 - chartBox.y
    expect(middle).toBeGreaterThan(250)
    expect(middle).toBeLessThan(450)
  })
}

test('a chart with only unreliable values offers the table', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'unreliable' })
  const chart = component.locator('.chart-v5').first()

  await expect(
    chart.getByText('Only unreliable values from 3 to 22 May 2026.'),
  ).toBeVisible()
  await expect(plotSvg(chart)).not.toContainText('1.0')
  await chart.getByRole('button', { name: 'Show as table' }).click()
  await expect(component.getByTestId('action')).toHaveText('table')
})

for (const placement of [
  'upper left',
  'upper right',
  'lower left',
  'lower right',
]) {
  for (const width of [900, 502]) {
    test(`reset zoom is free of a legend ${placement} at ${width}px`, async ({
      mount,
      page,
    }) => {
      const component = await mount(story, {
        kind: 'loading',
        placement,
        width,
      })
      const chart = component.locator('.chart-v5').nth(1)
      const plot = chart.locator(
        '.chart-container > svg > rect:not([data-layer])',
      )
      await expect(plot).toBeVisible()
      const box = (await plot.boundingBox())!
      const y = box.y + box.height / 2
      await page.mouse.move(box.x + box.width * 0.35, y)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width * 0.65, y, { steps: 5 })
      await page.mouse.up()

      const reset = chart.getByRole('button', { name: /^Reset zoom/ })
      await expect(reset).toBeVisible()
      const button = (await reset.boundingBox())!
      const legend = (await chart.locator('.chart-controls').boundingBox())!
      const overlaps =
        button.x < legend.x + legend.width &&
        legend.x < button.x + button.width &&
        button.y < legend.y + legend.height &&
        legend.y < button.y + button.height
      expect(overlaps).toBe(false)
    })
  }
}
