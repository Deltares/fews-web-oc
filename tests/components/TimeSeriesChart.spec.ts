import { test, expect } from '@playwright/test'

test('summarizes ensemble hover with the nearest member and min–max', async ({
  mount,
  page,
}) => {
  const component = await mount('charts/TimeSeriesChart/EnsembleMembers', {
    dataReady: true,
  })
  const curves = component.locator(
    '.chart-container svg .charts [data-chart-id^="forecast:"] path',
  )
  const summary = component.locator('.ensemble-hover-summary')
  const originalWidths = await curves.evaluateAll((paths) =>
    paths.map((path) => getComputedStyle(path).strokeWidth),
  )
  const dots = component.locator(
    '.chart-container svg [data-chart-id^="forecast:"] circle',
  )
  let pointer = { x: 0, y: 0 }
  for (const index of [0, 1]) {
    const point = await curves
      .nth(index)
      .evaluate((element: SVGPathElement) => {
        const point = element.getPointAtLength(0)
        const screen = new DOMPoint(point.x + 1, point.y).matrixTransform(
          element.getScreenCTM()!,
        )
        return { x: screen.x, y: screen.y }
      })
    pointer = point
    await page.mouse.move(point.x, point.y)
    await expect(summary).toHaveCount(1)
    await expect(summary).not.toContainText('GEFS forecast')
    await expect(summary).toHaveText(
      `${index + 1} m · member ${index} · min–max 1–2`,
    )
    await expect(curves.nth(index)).toHaveCSS('stroke-width', '2.5px')
    for (let member = 0; member < 3; member++) {
      await expect(dots.nth(member)).toHaveCSS(
        'opacity',
        member === index ? '1' : '0',
      )
      if (member !== index) {
        await expect(curves.nth(member)).toHaveCSS(
          'stroke-width',
          originalWidths[member],
        )
      }
    }
  }
  await page.mouse.move(0, 0)
  for (let member = 0; member < 3; member++) {
    await expect(curves.nth(member)).toHaveCSS(
      'stroke-width',
      originalWidths[member],
    )
    await expect(dots.nth(member)).toHaveCSS('opacity', '0')
  }
  await component.update({ dataReady: true, offset: 0.5 })
  await page.mouse.move(pointer.x + 1, pointer.y)
  await expect(summary).toContainText('min–max 1.5–2.5')

  await component
    .getByRole('button', { name: 'GEFS forecast', exact: true })
    .click()
  await page.mouse.move(pointer.x + 2, pointer.y)
  await expect(component.locator('.tooltip')).toHaveCSS('opacity', '0')
})

test('draws ensemble members independently when the last member has no values', async ({
  mount,
}) => {
  const component = await mount('charts/TimeSeriesChart/EnsembleMembers')
  await component.update({ dataReady: true })
  const memberPaths = component.locator(
    '.chart-container svg .charts [data-chart-id^="forecast:"] path',
  )
  await expect(memberPaths).toHaveCount(3)
  await expect(memberPaths.nth(0)).toHaveAttribute('d', /^M.+L/)
  await expect(memberPaths.nth(1)).toHaveAttribute('d', /^M.+L/)
  await expect(memberPaths.nth(2)).not.toHaveAttribute('d', /^M.+L/)
  await expect(
    component.getByText('GEFS forecast', { exact: true }),
  ).toHaveCount(1)

  const firstCurve = await memberPaths.first().elementHandle()
  const previousPath = await memberPaths.first().getAttribute('d')
  await component.update({ dataReady: true, offset: 0.5 })
  await expect(memberPaths.first()).not.toHaveAttribute('d', previousPath!)
  expect(await firstCurve!.evaluate((element) => element.isConnected)).toBe(
    true,
  )

  const legend = component.getByRole('button', {
    name: 'GEFS forecast',
    exact: true,
  })
  await legend.click()
  for (const curve of await memberPaths.all()) {
    await expect(curve).toHaveCSS('visibility', 'hidden')
  }
  await legend.click()
  await expect(memberPaths.first()).toHaveCSS('visibility', 'visible')

  await component.update({ dataReady: true, memberCount: 1 })
  await expect(memberPaths).toHaveCount(1)
  await expect(memberPaths.first()).toHaveAttribute('d', /^M.+L/)
})
test('ignores a URL chart engine override while the setting is disabled', async ({
  mount,
}) => {
  const component = await mount('charts/TimeSeriesChart/ThresholdSwitching', {
    engine: 'v4',
    queryEngine: 'v5',
  })

  await expect(component.locator('.chart-with-chips svg').first()).toBeVisible()
  await expect(component.locator('.chart-v5')).toHaveCount(0)
})

test('renders delayed series data after switching plot configurations', async ({
  mount,
}) => {
  const component = await mount('charts/TimeSeriesChart/ThresholdSwitching', {
    autoScaleY: true,
    includeMarkers: true,
  })
  const seriesPath = component
    .locator('svg .charts [data-chart-id="observation"] path')
    .first()
  await expect(seriesPath).toHaveAttribute('d', /^M.+L/)
  await expect(seriesPath).not.toHaveAttribute('d', /NaN|Infinity/)

  for (const withThresholds of [true, false, true, false]) {
    await component.update({ withThresholds, dataReady: false })
    await expect(seriesPath).not.toHaveAttribute('d', /^M.+L/)
    await component.update({ withThresholds, dataReady: true })
    await expect(seriesPath).toHaveAttribute('d', /^M.+L/)
    await expect(seriesPath).not.toHaveAttribute('d', /NaN|Infinity/)
  }
})

test('clears thresholds and restores axis limits when returning to a threshold-free plot', async ({
  mount,
}) => {
  const component = await mount('charts/TimeSeriesChart/ThresholdSwitching')
  const thresholdLabels = component.locator('svg .alert-lines text')
  const ticks = component
    .locator('svg text')
    .filter({ hasText: /^\d+(\.\d+)?$/ })
  await expect(ticks).not.toHaveCount(0)
  const initialTicks = await ticks.allTextContents()

  for (let roundTrip = 0; roundTrip < 2; roundTrip++) {
    await component.update({ withThresholds: true })
    await expect(thresholdLabels).toHaveText(['Regular Defense'])
    await expect(ticks).not.toHaveText(initialTicks)

    await component.update({ withThresholds: false })
    await expect(component.locator('svg .alert-lines > *')).toHaveCount(0)
    await expect(ticks).toHaveText(initialTicks)
  }
})

test('v5 draws the thresholds of another configuration, and removes them', async ({
  mount,
}) => {
  const props = { engine: 'v5', autoScaleY: true }
  const component = await mount(
    'charts/TimeSeriesChart/ThresholdSwitching',
    props,
  )
  const lines = component.locator('.chart-container [data-mark="rule"]')
  const entry = component.getByRole('button', { name: 'Thresholds' })
  await expect(component.locator('.chart-v5')).toBeVisible()

  for (let roundTrip = 0; roundTrip < 2; roundTrip++) {
    await component.update({ ...props, withThresholds: true })
    await expect(lines).toHaveCount(1)
    await expect(entry).toBeVisible()

    await component.update({ ...props, withThresholds: false })
    await expect(lines).toHaveCount(0)
    await expect(entry).toHaveCount(0)
  }
})

test('sets chart max height based on the number of chart siblings', async ({
  mount,
}) => {
  const component = await mount('charts/TimeSeriesChart/ThresholdSwitching', {
    chartCount: 1,
  })
  const charts = component.locator('.chart-with-chips')

  await expect(charts).toHaveCount(1)
  await expect(charts.first()).toHaveCSS(
    'max-height',
    'max(50%, 400px, min(100%, 1280px))',
  )

  await component.update({ chartCount: 2 })

  await expect(charts).toHaveCount(2)
  await expect(charts.nth(0)).toHaveCSS('max-height', '50%')
  await expect(charts.nth(1)).toHaveCSS('max-height', '50%')

  const svg = charts.nth(0).locator('.chart-container > svg')
  const initialHeight = (await svg.boundingBox())?.height ?? 0
  expect(initialHeight).toBeGreaterThan(0)

  await charts.first().evaluate((chart) => {
    const container = chart.parentElement as HTMLElement
    container.style.height = '600px'
  })

  await expect
    .poll(async () => (await svg.boundingBox())?.height ?? 0)
    .toBeGreaterThan(initialHeight + 50)

  await component.update({ chartCount: 1 })

  await expect(charts).toHaveCount(1)
  await expect(charts.first()).toHaveCSS(
    'max-height',
    'max(50%, 400px, min(100%, 1280px))',
  )
})

test('vertical profile charts are not limited by the regular chart heights', async ({
  mount,
}) => {
  const component = await mount('charts/TimeSeriesChart/ThresholdSwitching', {
    chartCount: 1,
    verticalProfile: true,
  })
  const charts = component.locator('.chart-with-chips')

  await expect(charts).toHaveCount(1)
  await expect(charts.first()).toHaveClass(/vertical-profile/)
  await expect(charts.first()).toHaveCSS('max-height', 'none')

  await component.update({ chartCount: 2, verticalProfile: true })

  await expect(charts).toHaveCount(2)
  await expect(charts.nth(0)).toHaveCSS('max-height', 'none')
  await expect(charts.nth(1)).toHaveCSS('max-height', 'none')

  const svg = charts.first().locator('.chart-container > svg')
  const initialHeight = (await svg.boundingBox())?.height ?? 0
  expect(initialHeight).toBeGreaterThan(0)

  await charts.first().evaluate((chart) => {
    const container = chart.parentElement as HTMLElement
    container.style.height = '600px'
  })

  await expect
    .poll(async () => (await svg.boundingBox())?.height ?? 0)
    .toBeGreaterThan(initialHeight + 50)
})

test('traces the hovered ensemble member in the v5 chart', async ({
  mount,
  page,
}) => {
  const component = await mount('charts/TimeSeriesChart/EnsembleMembers', {
    dataReady: true,
    engine: 'v5',
  })
  const members = component.locator(
    '.chart-container svg [data-mark="ensemble"] path',
  )
  await expect(members.first()).toHaveAttribute('d', /^M.+L/)
  // Replacing the ensemble mark must not invalidate the highlight plugin
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  for (const memberCount of [2, 4, 3]) {
    await component.update({ engine: 'v5', dataReady: true, memberCount })
    await expect(members.first()).toHaveAttribute('d', /^M.+L/)
  }
  const point = await members.first().evaluate((element: SVGPathElement) => {
    const quarter = element.getPointAtLength(element.getTotalLength() / 4)
    return new DOMPoint(quarter.x, quarter.y).matrixTransform(
      element.getScreenCTM()!,
    )
  })
  await page.mouse.move(point.x, point.y)

  const trace = component.locator(
    '[data-layer="highlight"] path[data-highlight="ensemble"]',
  )
  await expect(trace).toHaveCount(1)
  await expect(trace).toHaveCSS('stroke-width', '1.5px')
  // The trace follows the hovered member line on screen
  const box = (element: Element) => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return [x, y, width, height].map(Math.round)
  }
  expect(await trace.evaluate(box)).toEqual(await members.first().evaluate(box))
  expect(errors).toEqual([])
})
