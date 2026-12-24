import { expect, test } from '@playwright/test'

const nowStory = 'charts/v5/TimeSeriesChartV5/NowAndEnded'
const contrastStory = 'charts/v5/TimeSeriesChartV5/DarkContrastManySeries'
const noDataStory = 'charts/v5/TimeSeriesChartV5/NoData'
const unusableStory = 'charts/v5/TimeSeriesChartV5/UnusableColor'

// Not the module of the system time store, which has a similar name
const systemTimeRequest = /\/systemtime(\?|$)/i

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  )
}

test('R1-01 & T0: solid Now line with future tint, T0 side by side above the plot, dashed chosen time', async ({
  mount,
}) => {
  const component = await mount(nowStory)
  const svg = component.locator('.chart-container > svg')
  await expect(svg).toBeVisible()

  const nowLayer = svg.locator('[data-layer="current-time"]')
  const nowLine = svg.locator('[data-current-time-line]')
  const nowLabel = svg.locator('[data-current-time-label]')
  const futureTint = svg.locator('[data-layer="future-tint"]')
  const chosenLine = svg.locator('[data-cross-section-line]')
  const t0Mark = svg.locator('[data-time-marker]')
  const t0Label = svg.locator('[data-time-marker-label]')

  await expect(nowLayer).toBeVisible()
  await expect(nowLine).toHaveCount(1)
  await expect(nowLabel).toBeVisible()
  await expect(nowLabel.locator('text')).toHaveText('Now')
  await expect(svg.locator('[data-current-time-indicator]')).toBeHidden()
  await expect(futureTint).toBeVisible()
  await expect(t0Mark).toHaveCount(1)
  await expect(t0Label).toHaveText('T0')

  // Now line is solid; chosen time line stays dashed
  expect(
    await nowLine.evaluate((el) => getComputedStyle(el).strokeDasharray),
  ).toBe('none')
  expect(
    await chosenLine.evaluate((el) => getComputedStyle(el).strokeDasharray),
  ).not.toBe('none')

  // T0 and Now badges sit above the plot top edge and do not overlap
  const lineBox = (await nowLine.boundingBox())!
  const nowBox = (await nowLabel.boundingBox())!
  const t0Box = (await t0Label.boundingBox())!
  const calloutBox = (await svg
    .locator('[data-cross-section-callout]')
    .boundingBox())!

  expect(nowBox.y + nowBox.height).toBeLessThanOrEqual(lineBox.y + 1)
  expect(t0Box.y + t0Box.height).toBeLessThanOrEqual(lineBox.y + 1)
  expect(boxesOverlap(nowBox, t0Box)).toBe(false)
  expect(boxesOverlap(nowBox, calloutBox)).toBe(false)

  // Future tint covers the area to the right of the Now line
  const tintBox = (await futureTint.boundingBox())!
  expect(tintBox.x).toBeGreaterThanOrEqual(lineBox.x - 2)
  expect(tintBox.width).toBeGreaterThan(20)
})

test('R1-01: localises Now badge to Jetzt in German and hides line outside the period', async ({
  mount,
}) => {
  const component = await mount(nowStory, { locale: 'de' })
  const svg = component.locator('.chart-container > svg')
  await expect(svg.locator('[data-current-time-label] text')).toHaveText(
    'Jetzt',
  )

  await component.update({ locale: 'de', nowOffsetHours: 200 })
  await expect(svg.locator('[data-layer="current-time"]')).toBeHidden()
})

test('R1-01: shares one FEWS system-time clock across plots and omits Now in brush and vertical profile', async ({
  mount,
}) => {
  const component = await mount(nowStory, {
    secondChart: true,
    withBrush: true,
  })
  const chartSvgs = component.locator('.chart-container > svg')
  await expect(chartSvgs).toHaveCount(2)

  const firstX = (await chartSvgs
    .nth(0)
    .locator('[data-current-time-line]')
    .boundingBox())!.x
  const secondX = (await chartSvgs
    .nth(1)
    .locator('[data-current-time-line]')
    .boundingBox())!.x
  expect(Math.abs(firstX - secondX)).toBeLessThanOrEqual(1)

  // Brush chart does not show a Now line or T0 mark
  const brushSvg = component.locator('.brush-chart-container > svg')
  await expect(brushSvg).toBeVisible()
  await expect(brushSvg.locator('[data-layer="current-time"]')).toHaveCount(0)
  await expect(brushSvg.locator('[data-layer="time-markers"]')).toHaveCount(0)

  // Moving FEWS system time moves both stacked charts together
  await component.update({
    secondChart: true,
    withBrush: true,
    nowOffsetHours: 36,
  })
  await expect
    .poll(async () => {
      const next = (await chartSvgs
        .nth(0)
        .locator('[data-current-time-line]')
        .boundingBox())!.x
      return next - firstX
    })
    .toBeGreaterThan(20)
  const movedFirstX = (await chartSvgs
    .nth(0)
    .locator('[data-current-time-line]')
    .boundingBox())!.x
  const movedSecondX = (await chartSvgs
    .nth(1)
    .locator('[data-current-time-line]')
    .boundingBox())!.x
  expect(Math.abs(movedFirstX - movedSecondX)).toBeLessThanOrEqual(1)

  // Vertical profile has neither Now line nor T0 marks
  await component.update({ verticalProfile: true })
  await expect(
    component.locator('.chart-container > svg [data-layer="current-time"]'),
  ).toHaveCount(0)
  await expect(
    component.locator('.chart-container > svg [data-layer="time-markers"]'),
  ).toHaveCount(0)
})

test('R1-03: marks ended series with open circle, time only on same day, day and month on earlier day, and hides gaps', async ({
  mount,
}) => {
  // T0 is 24 Dec 01:00 UTC; selectedOffsetHours: 18 => 24 Dec 19:00 UTC (same day)
  const component = await mount(nowStory, {
    selectedOffsetHours: 18,
    withGapSeries: true,
    timeZone: 'UTC',
  })
  const svg = component.locator('.chart-container > svg')
  await expect(svg.locator('[data-cross-section-ended]').first()).toBeVisible()

  const endedLabel = svg.locator('[data-cross-section-ended-entry] text')
  await expect(endedLabel).toHaveCount(1)
  await expect(endedLabel).toHaveText(/·\s*01:00$/)
  await expect(endedLabel).not.toContainText('Dec')

  // Gap series (gauge-gap) has missing values at selected time: no marker or label
  await expect(
    svg.locator('[data-cross-section-entry*="gauge-gap"]'),
  ).toHaveCount(0)

  // Move chosen time to 25 Dec 06:00 UTC (next day): day and month appear
  await component.update({
    selectedOffsetHours: 29,
    withGapSeries: true,
    timeZone: 'UTC',
  })
  await expect(endedLabel).toHaveText(/·\s*24 Dec,\s*01:00$/)

  // Switching display time zone to America/New_York shifts 24 Dec 01:00 UTC to 23 Dec 20:00
  await component.update({
    selectedOffsetHours: 18,
    withGapSeries: true,
    timeZone: 'America/New_York',
  })
  await expect(endedLabel).toHaveText(/·\s*23 Dec,\s*20:00$/)
})

test('R1-04: uses neutral value labels and matches dark-contrast colours across lines, legend swatches and table headers', async ({
  mount,
}) => {
  const component = await mount(contrastStory, {
    theme: 'dark',
    colorContrast: 'auto',
    showTable: true,
  })
  const svg = component.locator('.chart-container > svg')
  await expect(svg).toBeVisible()

  // Neutral value labels include a coloured swatch dot
  await expect(svg.locator('[data-cross-section-swatch]').first()).toBeVisible()

  const firstLine = svg.locator('path[data-mark="line"]').first()
  const lineStroke = await firstLine.evaluate(
    (el) => getComputedStyle(el).stroke,
  )
  // Original stroke is #000080 (rgb(0, 0, 128)): must be adjusted in dark mode
  expect(lineStroke).not.toBe('rgb(0, 0, 128)')

  // Legend swatch uses the same adjusted colour as the line
  const legendStroke = await component
    .locator('.legend-symbol svg line')
    .first()
    .evaluate((el) => getComputedStyle(el).stroke)
  expect(legendStroke).toBe(lineStroke)

  // Table header accent uses the same adjusted colour as the line
  const tableAccent = component.locator('.ui-table__column-accent').first()
  await expect(tableAccent).toBeVisible()
  const accentColor = await tableAccent.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  )
  expect(accentColor).toBe(lineStroke)

  // Switching colorContrast to none restores the original colour everywhere
  await component.update({
    theme: 'dark',
    colorContrast: 'none',
    showTable: true,
  })
  await expect
    .poll(() => firstLine.evaluate((el) => getComputedStyle(el).stroke))
    .toBe('rgb(0, 0, 128)')
  await expect
    .poll(() =>
      component
        .locator('.legend-symbol svg line')
        .first()
        .evaluate((el) => getComputedStyle(el).stroke),
    )
    .toBe('rgb(0, 0, 128)')
  await expect
    .poll(() =>
      tableAccent.evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    .toBe('rgb(0, 0, 128)')
})

test('handles empty series without page errors', async ({ mount, page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  const component = await mount(noDataStory, { theme: 'dark' })
  const svg = component.locator('.chart-container > svg')
  await expect(svg).toBeVisible()
  await expect(svg.locator('[data-current-time-label] text')).toHaveText('Now')
  await expect(svg.locator('[data-time-marker-label]')).toHaveText('T0')
  expect(errors).toEqual([])
})

for (const color of ['', 'notacolor']) {
  for (const colorContrast of ['auto', 'none']) {
    test(`draws the chart with the unusable colour "${color}", contrast ${colorContrast}`, async ({
      mount,
    }) => {
      const component = await mount(unusableStory, { color, colorContrast })
      const lines = component.locator(
        '.chart-container > svg path[data-mark="line"]',
      )
      await expect(lines).toHaveCount(2)
      await expect(
        component.getByText('This chart cannot be shown.'),
      ).toHaveCount(0)
      // Drawn in the text colour of the chart
      await expect(lines.nth(1)).toHaveCSS('stroke', 'rgba(0, 0, 0, 0.6)')
    })
  }
}

for (const theme of ['light', 'dark']) {
  for (const colorContrast of ['auto', 'none']) {
    test(`default and black series have the line colour in the table header, ${theme} contrast ${colorContrast}`, async ({
      mount,
    }) => {
      const component = await mount(contrastStory, {
        theme,
        colorContrast,
        defaultColors: true,
      })
      const lines = component.locator(
        '.chart-container > svg path[data-mark="line"]',
      )
      const accents = component.locator('.ui-table__column-accent')
      await expect(lines).toHaveCount(8)
      for (const index of [0, 1]) {
        await expect
          .poll(async () => {
            const line = await lines
              .nth(index)
              .evaluate((el) => getComputedStyle(el).stroke)
            const accent = await accents
              .nth(index)
              .evaluate((el) => getComputedStyle(el).backgroundColor)
            return { accent, line }
          })
          .toEqual(
            expect.objectContaining({
              accent: expect.stringMatching(/^rgb/),
            }),
          )
        const line = await lines
          .nth(index)
          .evaluate((el) => getComputedStyle(el).stroke)
        await expect(accents.nth(index)).toHaveCSS('background-color', line)
      }
    })
  }
}

test('keeps the chart text at the size of the axes, with room for T0 and Now', async ({
  mount,
}) => {
  const component = await mount(nowStory)
  const svg = component.locator('.chart-container > svg')
  for (const label of [
    '[data-current-time-label] text',
    '[data-time-marker-label]',
    '[data-cross-section-callout] text',
  ]) {
    await expect(svg.locator(label).first()).toHaveCSS('font-size', '14.4px')
  }
  // Both labels stand above the plot, not inside it
  const line = (await svg.locator('[data-current-time-line]').boundingBox())!
  for (const label of [
    '[data-current-time-label]',
    '[data-time-marker-label]',
  ]) {
    const box = (await svg.locator(label).boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(line.y + 1)
  }
})

test('reserves the top margin only for a Now line or T0 mark in the period', async ({
  mount,
}) => {
  const component = await mount(nowStory, { withRunMarks: false })
  const svg = component.locator('.chart-container > svg')
  const plotTop = async () =>
    (await svg.locator('[data-current-time-line]').boundingBox())!.y -
    (await svg.boundingBox())!.y
  const withNow = await plotTop()
  expect(Math.round(withNow)).toBe(27)

  // Now outside the period, decided when the chart is made
  const without = await mount(nowStory, {
    withRunMarks: false,
    nowOffsetHours: 200,
  })
  await expect
    .poll(async () => {
      const chart = without.locator('.chart-container > svg')
      const grid = (await chart.locator('[data-layer="grid"]').boundingBox())!
      return Math.round(grid.y - (await chart.boundingBox())!.y)
    })
    .toBeLessThan(27)
})

test('shows no Now line when the system time request fails', async ({
  mount,
  page,
}) => {
  let requests = 0
  await page.route(systemTimeRequest, async (route) => {
    requests++
    await route.fulfill({ status: 500, body: 'no' })
  })
  const component = await mount(nowStory, { fixedSystemTime: false })
  const svg = component.locator('.chart-container > svg')
  await expect(svg.locator('[data-time-marker-label]')).toHaveText('T0')
  await expect.poll(() => requests).toBeGreaterThan(0)
  await expect(svg.locator('[data-layer="current-time"]')).toHaveCount(0)
})

test('shows the Now line once the system time has been received', async ({
  mount,
  page,
}) => {
  let release!: () => void
  const hold = new Promise<void>((resolve) => (release = resolve))
  await page.route(systemTimeRequest, async (route) => {
    await hold
    await route.fulfill({ body: '2026-12-24T19:00:00Z' })
  })
  const component = await mount(nowStory, { fixedSystemTime: false })
  const svg = component.locator('.chart-container > svg')
  await expect(svg.locator('[data-time-marker-label]')).toHaveText('T0')
  await expect(svg.locator('[data-layer="current-time"]')).toHaveCount(0)

  release()
  await expect(svg.locator('[data-current-time-label] text')).toHaveText('Now')
})
