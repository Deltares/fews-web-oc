import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'charts/v5/ThresholdLines/Thresholds'
const shots = process.env.THRESHOLD_SHOTS

const fourLevels = [
  { value: 3.5, label: 'Level one', color: '#00ff00' },
  { value: 4, label: 'Level two', color: '#ffff00' },
  { value: 4.5, label: 'Level three', color: '#fa9b17' },
  { value: 5.5, label: 'Level four', color: '#ff0000' },
].map((level) => ({ ...level, labelAlignment: 'left' }))
const colors = ['#1e88e5', '#b71c1c', '#2e7d32', '#8e63b5']

function item(index: number, options: object = {}) {
  return {
    request: `s${index}`,
    legend: `Water level Station ${index + 1}`,
    type: 'line',
    lineStyle: 'solid',
    color: colors[index % colors.length],
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    yAxis: { axisPosition: 'left', axisLabel: 'Water level' },
    thresholds: fourLevels,
    thresholdAxisScaling: 'all thresholds',
    ...options,
  }
}

const right = { axisPosition: 'right', axisLabel: 'Discharge' }
const charts = (page: Page) => page.locator('.chart-v5')
/** The lines that are drawn, also outside the plot, where they are cut off */
const lines = (scope: Page | Locator) =>
  scope.locator('.chart-container [data-mark="rule"]:not([display="none"])')
const entries = (page: Page) =>
  page.locator('.chart-legend button[data-legend-entry]')
const thresholds = (page: Page) =>
  entries(page).filter({ hasText: /^Thresholds/ })
const more = (page: Page) => page.locator('[data-legend-more]')
const rows = (page: Page) =>
  page.getByRole('dialog').locator('button[aria-pressed]')
const levels = (page: Page) =>
  page.getByRole('dialog').locator('[data-legend-level] button[aria-pressed]')
const plotOf = (scope: Page | Locator) =>
  scope.locator('.chart-container > svg > rect:not([data-layer])')

async function shoot(page: Page, name: string) {
  if (!shots) return
  await page.waitForTimeout(300)
  await page
    .getByTestId('ui-frame')
    .screenshot({ path: `${shots}/${name}.png` })
}

/** The numbers of the left axis with their height on the page */
async function readAxis(chart: Locator, side: 'left' | 'right' = 'left') {
  const plot = (await plotOf(chart).boundingBox())!
  const labels = await chart
    .locator('.chart-container > svg text')
    .evaluateAll((elements) =>
      elements.map((element) => {
        const { x, y, height } = element.getBoundingClientRect()
        return { text: element.textContent ?? '', x, y: y + height / 2 }
      }),
    )
  return labels
    .filter(
      ({ text, x }) =>
        /^[-−]?\d+(\.\d+)?$/.test(text) &&
        (side === 'left' ? x < plot.x : x > plot.x + plot.width),
    )
    .map(({ text, y }) => ({ value: Number(text.replace('−', '-')), y }))
    .sort((a, b) => a.value - b.value)
}

/** The value on an axis at the height of each line, from low to high */
async function readLineValues(
  chart: Locator,
  side: 'left' | 'right' = 'left',
): Promise<number[]> {
  const axis = await readAxis(chart, side)
  if (axis.length < 2) return []
  const [first, last] = [axis[0], axis.at(-1)!]
  const heights = await lines(chart).evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().y),
  )
  return heights
    .map(
      (y) =>
        first.value +
        ((y - first.y) / (last.y - first.y)) * (last.value - first.value),
    )
    .map((value) => Math.round(value * 10) / 10)
    .sort((a, b) => a - b)
}

/** The texts on the lines that are drawn, from high to low */
const labels = (page: Page) =>
  page
    .locator('[data-rule-label]:not([display="none"])')
    .evaluateAll((elements) =>
      elements
        .map((element) => ({
          text: element.textContent,
          ...(element.getBoundingClientRect().toJSON() as DOMRect),
        }))
        .sort((a, b) => a.y - b.y),
    )
const labelTexts = async (page: Page) =>
  (await labels(page)).map(({ text }) => text)

const topOf = async (chart: Locator) => (await readAxis(chart)).at(-1)?.value

test('draws each level once over the whole width, at its value', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0), item(1), item(2), item(3)]],
    data: { s0: {}, s1: {}, s2: {}, s3: {} },
    selected: '2026-12-23T12:00:00Z',
    runMark: true,
  })
  await expect(lines(page)).toHaveCount(4)
  await expect
    .poll(() => readLineValues(charts(page)))
    .toEqual([3.5, 4, 4.5, 5.5])
  const plot = (await plotOf(page).boundingBox())!
  for (const line of await lines(page).all()) {
    const { x, width } = (await line.boundingBox())!
    expect(Math.abs(x - plot.x)).toBeLessThan(1.5)
    // With half of the line at both ends
    expect(Math.abs(width - plot.width)).toBeLessThan(3)
  }
  await expect(page.locator('.chart-legend-title')).toHaveText(
    'Water level Station [m]',
  )
  await expect(entries(page)).toHaveCount(5)
  await shoot(page, 'four-series-light')
})

for (const [scaling, top] of [
  ['no thresholds', 3],
  ['two thresholds', 4.5],
  ['all thresholds', 6],
  [undefined, 6],
] as const) {
  test(`the axis with ${scaling ?? 'no scaling configured'}`, async ({
    mount,
    page,
  }) => {
    await mount(story, {
      subplots: [[item(0, { thresholdAxisScaling: scaling })]],
      data: { s0: {} },
    })
    await expect.poll(() => topOf(charts(page))).toBe(top)
    // Those outside the range are not drawn, also not at the edge
    await expect
      .poll(() => readLineValues(charts(page)))
      .toEqual(fourLevels.map(({ value }) => value).filter((v) => v <= top))
    await shoot(page, `scaling-${scaling ?? 'default'}`)
  })
}

test('a click on the entry hides the lines, and the axis follows', async ({
  mount,
  page,
}) => {
  const props = { subplots: [[item(0)]], data: { s0: {} } }
  const component = await mount(story, props)
  const svg = page.locator('.chart-container > svg')
  await svg.evaluate((element) => element.setAttribute('data-first', ''))
  await expect.poll(() => topOf(charts(page))).toBe(6)
  await thresholds(page).click()
  await expect(thresholds(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(lines(page)).toHaveCount(0)
  await expect.poll(() => topOf(charts(page))).toBe(3)

  // New data and another period keep it
  await component.update({ ...props, refresh: 1 })
  await component.update({ ...props, refresh: 2, shift: 24 })
  await expect(page.locator('.chart-container')).toContainText('28')
  await expect(thresholds(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(lines(page)).toHaveCount(0)

  await thresholds(page).press('Enter')
  await expect(lines(page)).toHaveCount(4)
  await expect.poll(() => topOf(charts(page))).toBe(6)
  // The same plot all the time
  await expect(svg).toHaveAttribute('data-first', '')
})

test('Alt+click shows only the thresholds, or only a series', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0), item(1)]],
    data: { s0: {}, s1: {} },
  })
  await thresholds(page).click({ modifiers: ['Alt'] })
  await expect(
    page.locator('.chart-legend button[aria-pressed="true"]'),
  ).toHaveText(['Thresholds'])
  await expect(lines(page)).toHaveCount(4)
  // The lines still have an axis to read them from
  await expect
    .poll(() => readLineValues(charts(page)))
    .toEqual([3.5, 4, 4.5, 5.5])

  await entries(page).first().press('Alt+Enter')
  await expect(entries(page).first()).toHaveAttribute('aria-pressed', 'true')
  await expect(thresholds(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(lines(page)).toHaveCount(0)
})

test('a second Alt+click shows what was there before the first', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0), item(1), item(2)]],
    data: { s0: {}, s1: {}, s2: {} },
  })
  const pressed = page.locator('.chart-legend button[aria-pressed="true"]')
  const [first, second, third] = [0, 1, 2].map((index) =>
    entries(page).nth(index),
  )
  await more(page).click()
  // Hidden by the user, so they stay hidden
  await levels(page).first().click()
  await page.keyboard.press('Escape')
  await third.click()
  await expect(lines(page)).toHaveCount(3)

  // By way of another entry, and with the keyboard
  await first.click({ modifiers: ['Alt'] })
  await expect(pressed).toHaveCount(1)
  await expect(lines(page)).toHaveCount(0)
  await second.press('Alt+Enter')
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toHaveAttribute('aria-pressed', 'false')
  await second.press('Alt+Enter')
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await expect(third).toHaveAttribute('aria-pressed', 'false')
  await expect(lines(page)).toHaveCount(3)

  // One level, and back
  await more(page).click()
  const level = levels(page).nth(2)
  await level.click({ modifiers: ['Alt'] })
  await expect(lines(page)).toHaveCount(1)
  await level.click({ modifiers: ['Alt'] })
  await expect(lines(page)).toHaveCount(3)
  await expect(levels(page).first()).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Escape')

  // After another change it is the first time again
  await first.click({ modifiers: ['Alt'] })
  await second.click()
  await first.click({ modifiers: ['Alt'] })
  await expect(pressed).toHaveCount(1)
  await first.click({ modifiers: ['Alt'] })
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await expect(third).toHaveAttribute('aria-pressed', 'false')
})

test('the popover lists the levels, which can be hidden one by one', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0)]],
    data: { s0: {} },
  })
  await expect(more(page)).toHaveAccessibleName(
    'Show all series and threshold levels',
  )
  await more(page).click()
  await expect(levels(page)).toHaveText([
    /^Level four\s*5\.5 m$/,
    /^Level three\s*4\.5 m$/,
    /^Level two\s*4\.0 m$/,
    /^Level one\s*3\.5 m$/,
  ])
  await shoot(page, 'popover-light')
  await expectNoViolations(page, '[role="dialog"]')

  // The highest does not count in the axis any more
  await levels(page).first().click()
  await expect(levels(page).first()).toHaveAttribute('aria-pressed', 'false')
  await expect(lines(page)).toHaveCount(3)
  await expect.poll(() => topOf(charts(page))).toBe(5)
  await expect(thresholds(page)).toHaveAttribute('aria-pressed', 'true')

  // Only this one, next to the series
  await levels(page).nth(2).focus()
  await page.keyboard.press('Alt+Enter')
  await expect(lines(page)).toHaveCount(1)
  await expect.poll(() => readLineValues(charts(page))).toEqual([4])
  await expect(entries(page).first()).toHaveAttribute('aria-pressed', 'true')

  await rows(page)
    .filter({ hasText: /^Thresholds/ })
    .click()
  await expect(lines(page)).toHaveCount(0)
  await rows(page)
    .filter({ hasText: /^Thresholds/ })
    .click()
  await expect(lines(page)).toHaveCount(4)
})

test('two axes with their own thresholds, and one on both', async ({
  mount,
  page,
}) => {
  const both = [{ value: 5, label: 'Shared', color: '#ff0000' }]
  await mount(story, {
    subplots: [
      [
        item(0, { thresholds: both, thresholdAxis: 'both' }),
        item(1, {
          yAxis: right,
          thresholds: [{ value: 30, label: 'High flow', color: '#fa9b17' }],
        }),
      ],
    ],
    data: { s0: {}, s1: { level: 20, amplitude: 5, unit: 'm3/s' } },
  })
  await expect(lines(page)).toHaveCount(3)
  await expect
    .poll(async () => (await readLineValues(charts(page))).includes(5))
    .toBe(true)
  await expect
    .poll(async () => await readLineValues(charts(page), 'right'))
    .toEqual(expect.arrayContaining([5, 30]))
  await shoot(page, 'two-axes-light')
  await more(page).click()
  await expect(levels(page)).toHaveText([
    /^High flow\s*30 m3\/s$/,
    /^Shared\s*5 m$/,
  ])
  // Its lines on both axes go together
  await levels(page).nth(1).click()
  await expect(lines(page)).toHaveCount(1)
})

test('a series without values shows its thresholds with the axis', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0, { thresholdAxisScaling: 'no thresholds' })], [item(1)]],
    data: { s0: { empty: true }, s1: {} },
    height: '700px',
  })
  const empty = charts(page).first()
  await expect(empty.getByText(/^No values from/)).toBeVisible()
  await expect.poll(() => readLineValues(empty)).toEqual([3.5, 4, 4.5, 5.5])
  await shoot(page, 'no-values-light')

  // Without them the axis is blank again
  await empty.getByRole('button', { name: /^Thresholds/ }).click()
  await expect(lines(empty)).toHaveCount(0)
  await expect.poll(async () => (await readAxis(empty)).length).toBe(0)
  // The other chart has its own legend
  await expect(lines(charts(page).nth(1))).toHaveCount(4)
})

test('a series without values keeps its configured range', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [
      [
        item(0, {
          yAxis: {
            ...right,
            axisPosition: 'left' as const,
            axisMinValue: 0,
            axisMaxValue: 8,
          },
        }),
      ],
    ],
    data: { s0: { empty: true } },
  })
  await expect(lines(page)).toHaveCount(4)
  await expect.poll(() => topOf(charts(page))).toBe(8)
})

test('a wind direction keeps its degrees, without lines', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [
      [
        item(0, {
          yAxis: { axisPosition: 'left', axisMinValue: 0, axisMaxValue: 360 },
        }),
      ],
    ],
    data: { s0: { level: 180, amplitude: 90 } },
  })
  await expect.poll(() => topOf(charts(page))).toBe(360)
  await expect(lines(page)).toHaveCount(0)
  await expect(entries(page)).toHaveCount(1)
})

test('bars, an area and an ensemble keep their marks', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [
      [item(0, { lineStyle: 'bar' })],
      [item(1, { lineStyle: 'area' })],
      [item(2)],
    ],
    data: { s0: {}, s1: {}, s2: { members: 5 } },
    height: '900px',
  })
  for (const index of [0, 1, 2]) {
    const chart = charts(page).nth(index)
    await expect(lines(chart)).toHaveCount(4)
    await expect.poll(() => readLineValues(chart)).toEqual([3.5, 4, 4.5, 5.5])
    // Drawn over the values
    await expect(
      chart.locator('.chart-container [data-mark]').last(),
    ).toHaveAttribute('data-mark', 'rule')
  }
  await shoot(page, 'bars-area-ensemble-light')
})

test('thresholds are not in the tooltip and have no value labels', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0)]],
    data: { s0: {} },
    selected: '2026-12-23T12:00:00Z',
  })
  await expect(lines(page)).toHaveCount(4)
  await expect(
    page.locator('.chart-container > svg [data-cross-section-label]'),
  ).toHaveCount(1)
  // On the line itself
  const line = (await lines(page).nth(1).boundingBox())!
  await page.mouse.move(line.x + line.width / 3, line.y)
  await expect(page.locator('[data-tooltip-entry]')).toHaveCount(1)
  await expect(page.locator('[data-tooltip-entry]')).toContainText('Station 1')
})

test('a zoom keeps its range on new data, and can be reset', async ({
  mount,
  page,
}) => {
  const props = { subplots: [[item(0)]], data: { s0: {} }, brush: true }
  const component = await mount(story, props)
  await expect.poll(() => topOf(charts(page))).toBe(6)
  const plot = (await plotOf(charts(page)).first().boundingBox())!
  const drag = async (from: [number, number], to: [number, number]) => {
    const at = ([x, y]: [number, number]) =>
      [plot.x + plot.width * x, plot.y + plot.height * y] as const
    await page.mouse.move(...at(from))
    await page.mouse.down()
    await page.mouse.move(...at(to), { steps: 6 })
    await page.mouse.up()
  }
  // Only the values below the lowest threshold
  await drag([0.5, 0.55], [0.5, 0.95])
  await expect.poll(async () => (await topOf(charts(page)))! < 3.5).toBe(true)
  const top = await topOf(charts(page))
  await component.update({ ...props, refresh: 1 })
  await thresholds(page).click()
  await thresholds(page).click()
  await expect(lines(page)).toHaveCount(0)
  expect(await topOf(charts(page))).toBe(top)
  await page.getByRole('button', { name: /^Reset zoom/ }).click()
  await expect.poll(() => topOf(charts(page))).toBe(6)

  await drag([0.2, 0.5], [0.6, 0.5])
  await expect(
    page.getByRole('button', { name: /^Reset zoom, showing/ }),
  ).toBeVisible()
  await expect.poll(() => topOf(charts(page))).toBe(6)
  await component.update({ ...props, refresh: 2 })
  await expect
    .poll(() => readLineValues(charts(page)))
    .toEqual([3.5, 4, 4.5, 5.5])
})

test('the brush has no thresholds', async ({ mount, page }) => {
  await mount(story, { subplots: [[item(0)]], data: { s0: {} }, brush: true })
  const brush = page.locator('.brush-chart-container')
  await expect(brush.locator('svg')).toBeVisible()
  await expect(lines(page)).toHaveCount(4)
  await expect(brush.locator('[data-mark="rule"]')).toHaveCount(0)
  // The values fill it, as nothing else counts in its range
  const line = (await brush.locator('[data-mark]').first().boundingBox())!
  const plot = (await brush.locator('svg').boundingBox())!
  expect(line.height).toBeGreaterThan((plot.height - 30) * 0.6)
})

test('in the dark theme, a low chart and a legend on the plot', async ({
  mount,
  page,
}) => {
  const props = {
    subplots: [[item(0)]],
    data: { s0: {} },
    selected: '2026-12-23T12:00:00Z',
  }
  const component = await mount(story, { ...props, theme: 'dark' })
  await expect(lines(page)).toHaveCount(4)
  // The configured colors
  for (const [index, { color }] of fourLevels.entries()) {
    await expect(lines(page).nth(index)).toHaveAttribute('stroke', color)
  }
  await shoot(page, 'one-series-dark')
  await more(page).click()
  await expect(levels(page)).toHaveCount(4)
  await shoot(page, 'popover-dark')
  await expectNoViolations(page, '[role="dialog"]')
  await page.keyboard.press('Escape')
  await component.update({ ...props, height: '230px', theme: 'light' })
  await expect(page.locator('[data-legend-value]').first()).toBeVisible()
  await shoot(page, 'low-light')
  await component.update({
    ...props,
    height: '430px',
    placement: 'upper right',
  })
  await expect(thresholds(page)).toBeVisible()
  await shoot(page, 'overlay-light')
})

/** The levels in the header of the series: `{ 0: 'river', 1: 'dike' }` */
const headerOf = (groupOf: Record<number, string>) =>
  Object.entries(groupOf).flatMap(([index, ids]) =>
    ids.split(' ').map((groupId) => ({
      id: `${groupId}-${index}`,
      name: fourLevels[Number(index)].label,
      value: `${fourLevels[Number(index)].value}`,
      type: 'levelThreshold',
      groupId,
      groupName: `Levels of the ${groupId}`,
    })),
  )
const legendTexts = (page: Page) => entries(page).allTextContents()

test('one group is the heading of the levels in the popover', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0)]],
    data: {
      s0: {
        header: headerOf({ 0: 'river', 1: 'river', 2: 'river', 3: 'river' }),
      },
    },
  })
  await expect(thresholds(page)).toHaveCount(1)
  await more(page).click()
  await expect(page.locator('[data-legend-heading]')).toHaveText(
    'Levels of the river',
  )
  await expect(levels(page)).toHaveCount(4)
  await shoot(page, 'one-group-popover-light')
  await expectNoViolations(page, '[role="dialog"]')
})

test('two groups have their own entries, also after a refresh', async ({
  mount,
  page,
}) => {
  const header = headerOf({ 0: 'river', 1: 'river dike', 2: 'dike', 3: 'dike' })
  const props = { subplots: [[item(0)]], data: { s0: { header } } }
  // The lines are there before the data with the groups
  const component = await mount(story, { ...props, data: {} })
  await expect(lines(page)).toHaveCount(4)
  await expect(thresholds(page)).toHaveCount(1)
  const svg = page.locator('.chart-container > svg')
  await svg.evaluate((element) => element.setAttribute('data-first', ''))

  await component.update(props)
  const river = entries(page).filter({ hasText: 'Levels of the river' })
  const dike = entries(page).filter({ hasText: 'Levels of the dike' })
  await expect(river).toBeVisible()
  await expect(dike).toBeVisible()
  await expect(thresholds(page)).toHaveCount(0)
  await expect(lines(page)).toHaveCount(4)
  await more(page).click()
  await expect(levels(page)).toHaveCount(5)
  await shoot(page, 'two-groups-popover-light')
  await page.keyboard.press('Escape')

  // The level in both groups stays, and the axis follows the others
  await dike.click()
  await expect(lines(page)).toHaveCount(2)
  await expect.poll(() => readLineValues(charts(page))).toEqual([3.5, 4])
  await expect.poll(() => topOf(charts(page))).toBeLessThan(5)

  const texts = await legendTexts(page)
  await component.update({ ...props, refresh: 1 })
  await component.update({ ...props, refresh: 2, shift: 24 })
  await expect(page.locator('.chart-container')).toContainText('28')
  expect(await legendTexts(page)).toEqual(texts)
  await expect(dike).toHaveAttribute('aria-pressed', 'false')
  await expect(lines(page)).toHaveCount(2)

  await river.click()
  await expect(lines(page)).toHaveCount(0)

  await dike.click({ modifiers: ['Alt'] })
  await expect(
    page.locator('.chart-legend button[aria-pressed="true"]'),
  ).toHaveText(['Levels of the dike'])
  await expect(lines(page)).toHaveCount(3)
  await expect(svg).toHaveAttribute('data-first', '')
})

test('hidden thresholds stay hidden when their groups arrive', async ({
  mount,
  page,
}) => {
  const header = headerOf({ 0: 'river', 1: 'river', 2: 'dike' })
  const props = { subplots: [[item(0)]], data: { s0: { header } } }
  const component = await mount(story, { ...props, data: {} })
  await thresholds(page).click()
  await expect(lines(page)).toHaveCount(0)
  await component.update(props)
  // The one that is in no group has the general name
  await expect(entries(page)).toHaveText([
    'Water level Station 1',
    'Levels of the river',
    'Levels of the dike',
    'Thresholds',
  ])
  await expect(
    page.locator('.chart-legend button[aria-pressed="false"]'),
  ).toHaveCount(3)
  await expect(lines(page)).toHaveCount(0)
})

test('two levels with the same value are one line', async ({ mount, page }) => {
  await mount(story, {
    subplots: [
      [
        item(0, {
          thresholds: [
            { value: 4, label: 'Level one', color: '#00ff00' },
            { value: 4, label: 'Level two', color: '#ff0000' },
          ],
        }),
      ],
    ],
    data: { s0: { header: headerOf({ 0: 'river' }) } },
  })
  await expect(lines(page)).toHaveCount(1)
  await more(page).click()
  await levels(page).filter({ hasText: 'Level one' }).click()
  await expect(lines(page)).toHaveCount(1)
  await levels(page).filter({ hasText: 'Level two' }).click()
  await expect(lines(page)).toHaveCount(0)
})

for (const theme of ['light', 'dark']) {
  test(`the image has the lines and their levels, from the ${theme} theme`, async ({
    mount,
    page,
  }) => {
    await mount(story, {
      subplots: [[item(0)]],
      data: { s0: { header: headerOf({ 0: 'river', 1: 'dike' }) } },
      image: true,
      theme,
    })
    await more(page).click()
    await levels(page).filter({ hasText: 'Level four' }).click()
    await page.keyboard.press('Escape')
    await expect(lines(page)).toHaveCount(3)
    await page.evaluate(() => {
      const create = URL.createObjectURL.bind(URL)
      URL.createObjectURL = (object: Blob) => {
        if (object.type.startsWith('image/svg')) {
          void object.text().then((svg) => Object.assign(window, { svg }))
        }
        return create(object)
      }
    })
    await page.getByRole('button', { name: /^More actions for / }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('menuitem', { name: 'Save as PNG' }).click()
    const file = await download
    if (shots) await file.saveAs(`${shots}/image-from-${theme}.png`)

    const texts = await page.evaluate(() => {
      const { svg } = window as unknown as { svg: string }
      const root = new DOMParser().parseFromString(svg, 'image/svg+xml')
      return Array.from(root.querySelectorAll('text'), (text) =>
        text.textContent?.trim(),
      )
    })
    expect(texts).toEqual(
      expect.arrayContaining([
        'Water level Station 1',
        'Level three: 4.5 m',
        'Level two: 4.0 m',
        'Level one: 3.5 m',
      ]),
    )
    expect(texts.join()).not.toContain('Level four')
    expect(texts.join()).not.toContain('weboc')
  })
}

test('a legend on the plot stays within it, also in a low chart', async ({
  mount,
  page,
}) => {
  const props = {
    subplots: [[item(0)]],
    data: { s0: {} },
    placement: 'upper right',
  }
  const component = await mount(story, props)
  for (const height of [145, 155, 165, 175, 185, 200]) {
    await component.update({ ...props, height: `${height}px` })
    // Its own list, or one button for all
    await expect(more(page)).toBeVisible()
    await expect
      .poll(async () => {
        const plot = (await plotOf(charts(page)).boundingBox())!
        const legend = (await page.locator('.chart-legend').boundingBox())!
        return plot.y + plot.height - legend.y - legend.height
      }, `${height}px`)
      .toBeGreaterThanOrEqual(0)
  }
})

test('the lines have their name, value and exact color', async ({
  mount,
  page,
}) => {
  await mount(story, { subplots: [[item(0)]], data: { s0: {} } })
  await expect
    .poll(() => labelTexts(page))
    .toEqual([
      'Level four 5.5',
      'Level three 4.5',
      'Level two 4.0',
      'Level one 3.5',
    ])
  const yellow = page.locator('.chart-container [stroke="#ffff00"]')
  await expect(yellow).not.toHaveCount(0)
  await shoot(page, 'labels-light')
})

test('close levels show the text of the highest, or use the other side', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0)]],
    data: { s0: { amplitude: 20 } },
    height: '240px',
    selected: '2026-12-23T12:00:00Z',
    runMark: true,
  })
  await expect.poll(() => labelTexts(page)).toContain('Level four 5.5')
  const boxes = await labels(page)
  for (const [index, a] of boxes.entries()) {
    for (const b of boxes.slice(index + 1)) {
      const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top
      expect(apart, `${a.text} and ${b.text}`).toBe(true)
    }
  }
  await shoot(page, 'labels-close-light')
})

for (const theme of ['light', 'dark']) {
  test(`with two axes a text is beside its own, ${theme}`, async ({
    mount,
    page,
  }) => {
    const level = (value: number, label: string, color: string) => ({
      value,
      label,
      color,
      labelAlignment: 'left',
    })
    await mount(story, {
      subplots: [
        [
          item(0, { thresholds: [level(5, 'High', '#ff0000')] }),
          item(1, {
            yAxis: right,
            thresholds: [level(28, 'Discharge', '#ffff00')],
          }),
        ],
      ],
      data: { s0: {}, s1: { level: 20, amplitude: 5, unit: 'm³/s' } },
      width: '860px',
      theme,
    })
    await expect
      .poll(async () => (await labelTexts(page)).toSorted())
      .toEqual(['Discharge 28 m³/s', 'High 5 m'])
    const plot = (await plotOf(charts(page)).boundingBox())!
    const middle = plot.x + plot.width / 2
    const found = await labels(page)
    expect(found.find(({ text }) => text === 'High 5 m')!.right).toBeLessThan(
      middle,
    )
    expect(
      found.find(({ text }) => text?.startsWith('Discharge'))!.left,
    ).toBeGreaterThan(middle)
    await shoot(page, `labels-two-axes-${theme}`)
  })
}

test('no text is under a legend on the plot', async ({ mount, page }) => {
  // So close that their texts would use both sides
  const thresholds = [
    fourLevels[0],
    { ...fourLevels[0], value: 3.7, label: 'Level two' },
  ]
  await mount(story, {
    subplots: [[item(0, { thresholds })]],
    data: { s0: { amplitude: 5 } },
    placement: 'upper right',
  })
  await expect
    .poll(() => labelTexts(page))
    .toEqual(['Level two 3.7', 'Level one 3.5'])
  const legend = (await page.locator('.chart-legend').boundingBox())!
  for (const { text, right } of await labels(page)) {
    expect(right, text!).toBeLessThan(legend.x)
  }
})

for (const placement of ['upper left', 'upper right', 'lower right']) {
  test(`in a low chart no text is under a legend, ${placement}`, async ({
    mount,
    page,
  }) => {
    const props = { subplots: [[item(0)]], data: { s0: {} }, placement }
    const component = await mount(story, props)
    for (const height of [150, 190, 240]) {
      await component.update({ ...props, height: `${height}px` })
      await expect(async () => {
        const legend = (await page.locator('.chart-legend').boundingBox())!
        const found = await labels(page)
        expect(found.map(({ text }) => text)).toContain('Level four 5.5')
        for (const { text, left, right } of found) {
          const apart = right <= legend.x || left >= legend.x + legend.width
          expect(apart, `${text} at ${height}px`).toBe(true)
        }
      }).toPass({ timeout: 4000 })
      await shoot(page, `low-${placement}-${height}`)
    }
  })
}

test('in a small chart each level has its text beside T0 and Now', async ({
  mount,
  page,
}) => {
  const level = (value: number, label: string, color: string) => ({
    value,
    label,
    color,
    labelAlignment: 'right',
  })
  const axisLabel = 'Water level (m + reference level)'
  await mount(story, {
    subplots: [
      [
        item(0, {
          yAxis: { axisPosition: 'left', axisLabel },
          thresholds: [
            level(2, 'Watch', '#b8a01c'),
            level(2.5, 'Alert', '#ff8000'),
            level(3, 'Warning', '#ff0000'),
          ],
        }),
      ],
    ],
    // From -1 to just above the highest level
    data: { s0: { level: 1.1, amplitude: 2.1, unit: 'm + reference level' } },
    runs: [88, 89],
    now: 98,
    width: '460px',
    height: '265px',
  })
  // The labels of the case, which leave no room in the middle
  const svg = charts(page).locator('.chart-container > svg')
  for (const text of ['T0 [1]', 'T0 [2]', 'Now']) {
    await expect(svg.getByText(text, { exact: true })).toBeVisible()
  }
  const plot = (await plotOf(charts(page)).boundingBox())!
  expect([Math.round(plot.width), Math.round(plot.height)]).toEqual([360, 170])
  await shoot(page, 'small-with-runs')
  await expect
    .poll(() => labelTexts(page))
    .toEqual(['Warning 3.0', 'Alert 2.5', 'Watch 2.0'])
  await expect(lines(page)).toHaveCount(3)
})

/** A chart with a level on each axis, in another unit, and two T0 labels */
const twoUnits = (width: number, value: number) => {
  const thresholds = (level: number) => [
    { value: level, label: 'Warning', color: '#ff0000' },
  ]
  return {
    subplots: [
      [
        item(0, { thresholds: thresholds(3) }),
        item(1, { yAxis: right, thresholds: thresholds(value) }),
      ],
    ],
    data: { s0: {}, s1: { level: 15, amplitude: 5, unit: 'm³/s' } },
    runs: [88, 89],
    now: 98,
    width: `${width}px`,
    height: '265px',
  }
}

test('in a small chart the names go before their units', async ({
  mount,
  page,
}) => {
  const component = await mount(story, twoUnits(460, 25.5))
  await expect(charts(page).getByText('T0 [2]', { exact: true })).toBeVisible()
  let named = 0
  for (const value of [25.5, 25, 22, 18, 15.5]) {
    await component.update(twoUnits(460, value))
    // After T0 has its place, which can still take a text away
    await page.waitForTimeout(500)
    const texts = await labelTexts(page)
    expect(texts.join()).not.toContain('m')
    expect(texts).toContain(value % 1 ? 'Warning 3.0' : 'Warning 3')
    if (texts.includes(`Warning ${value}`)) named++
  }
  expect(named).toBeGreaterThanOrEqual(4)
  await shoot(page, 'small-two-units')
})

test('the units come and go with the width, without flicker', async ({
  mount,
  page,
}) => {
  const without = ['Warning 25', 'Warning 3']
  const withUnit = ['Warning 25 m³/s', 'Warning 3 m']
  const component = await mount(story, twoUnits(700, 25))
  for (const [width, texts] of [
    [700, without],
    [790, without],
    [800, withUnit],
    [785, withUnit],
    [775, without],
    [790, without],
  ] as const) {
    await component.update(twoUnits(width, 25))
    await page.waitForTimeout(400)
    expect((await labelTexts(page)).toSorted(), `${width}px`).toEqual(texts)
    if (width === 800) await shoot(page, 'wide-two-units')
  }
})

test('many series leave the entry of the thresholds in the row', async ({
  mount,
  page,
}) => {
  const series = Array.from({ length: 40 }, (_, index) => item(index))
  const data = Object.fromEntries(series.map(({ request }) => [request, {}]))
  const props = { subplots: [series], data }
  const component = await mount(story, props)
  for (const width of ['780px', '460px', '360px']) {
    await component.update({ ...props, width })
    await expect(thresholds(page)).toBeVisible()
    await expect(more(page)).toHaveText(/^\s*\+\d+\s*$/)
    // All entries that are not in the list only
    await expect(async () => {
      const shown = await entries(page).count()
      const hidden = Number((await more(page).textContent())!.trim())
      expect(shown + hidden, width).toBe(41)
      expect(shown, width).toBeGreaterThan(1)
      const row = (await page.locator('.chart-legend').boundingBox())!
      const button = (await more(page).boundingBox())!
      expect(button.x + button.width).toBeLessThanOrEqual(row.x + row.width)
    }).toPass({ timeout: 4000 })
    await shoot(page, `many-series-${width}`)
  }
  await expect(lines(page)).toHaveCount(4)
  await thresholds(page).click()
  await expect(lines(page)).toHaveCount(0)
  await expect(thresholds(page)).toHaveAttribute('aria-pressed', 'false')
})

/** Whether the names are drawn over all lines */
const areNamesOnTop = (page: Page) =>
  charts(page)
    .locator('.chart-container > svg')
    .evaluate((svg) => {
      const layer = svg.querySelector('[data-layer="rule-labels"]')
      const drawn = svg.querySelectorAll('[data-mark="rule"]')
      return (
        !!layer &&
        drawn.length > 0 &&
        [...drawn].every(
          (line) =>
            line.compareDocumentPosition(layer) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        )
      )
    })

test('names are over the lines again after hiding and showing', async ({
  mount,
  page,
}) => {
  const header = headerOf({ 0: 'river', 1: 'river', 2: 'dike', 3: 'dike' })
  const props = { subplots: [[item(0)]], data: { s0: {} } }
  const component = await mount(story, props)
  const all = ['Level four 5.5', 'Level three 4.5', 'Level two 4.0']
  all.push('Level one 3.5')
  const expectAsAtFirst = async () => {
    await expect.poll(() => labelTexts(page)).toEqual(all)
    expect(await areNamesOnTop(page)).toBe(true)
  }
  await expectAsAtFirst()

  // All of them
  await thresholds(page).click()
  await expect.poll(() => labelTexts(page)).toEqual([])
  await thresholds(page).click()
  await expect(lines(page)).toHaveCount(4)
  await shoot(page, 'shown-again')
  await expectAsAtFirst()

  // One level
  await more(page).click()
  await levels(page).first().click()
  await expect.poll(() => labelTexts(page)).toEqual(all.slice(1))
  await levels(page).first().click()
  await expectAsAtFirst()
  await page.keyboard.press('Escape')

  // One group
  await component.update({ ...props, data: { s0: { header } } })
  const dike = entries(page).filter({ hasText: 'Levels of the dike' })
  await dike.click()
  await expect.poll(() => labelTexts(page)).toEqual(all.slice(2))
  await dike.click()
  await expectAsAtFirst()
})

const threeLevels = [
  { value: 2, label: 'Watch', color: '#b8a01c' },
  { value: 2.5, label: 'Alert', color: '#ff8000' },
  { value: 3, label: 'Warning', color: '#ff0000' },
]

test('in a low chart the highest level has its name between T0 at both edges', async ({
  mount,
  page,
}) => {
  await mount(story, {
    subplots: [[item(0, { thresholds: threeLevels })]],
    data: { s0: { level: 1.1, amplitude: 2.1 } },
    runs: [10, 158],
    width: '600px',
    height: '190px',
  })
  const svg = charts(page).locator('.chart-container > svg')
  await expect(svg.getByText('T0 [1]', { exact: true })).toBeVisible()
  await expect(svg.getByText('T0 [2]', { exact: true })).toBeVisible()
  const plot = (await plotOf(charts(page)).boundingBox())!
  await shoot(page, 'low-runs-at-edges')
  await page.waitForTimeout(300)
  expect([Math.round(plot.width), Math.round(plot.height)]).toEqual([500, 95])
  expect(await labelTexts(page)).toContain('Warning 3.0')
})

test('the name of a level at the top is on its own line', async ({
  mount,
  page,
}) => {
  const thresholds = [
    { value: 2.75, label: 'Alert', color: '#ff8000' },
    { value: 2.98, label: 'Warning', color: '#ff0000' },
  ]
  await mount(story, {
    subplots: [
      [item(0, { thresholds, thresholdAxisScaling: 'no thresholds' })],
    ],
    data: { s0: {} },
    height: '190px',
  })
  await expect(lines(page)).toHaveCount(2)
  await shoot(page, 'level-at-top')
  await page.waitForTimeout(300)
  const label = (await labels(page)).find(({ text }) => text === 'Warning 2.98')
  expect(label).toBeDefined()
  const center = label!.y + label!.height / 2
  const [alert, warning] = await lines(page).evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().y),
  )
  expect(warning).toBeLessThan(alert)
  expect(Math.abs(center - warning)).toBeLessThan(Math.abs(center - alert))
})
