import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'charts/v5/ChartLegendV5/DisplayLegend'
const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 20)
const END = Date.UTC(2026, 11, 27)
/** The time that is selected in most tests */
const SELECTED = '2026-12-23T12:00:00Z'
const shots = process.env.LEGEND_SHOTS

interface TestSeries {
  name: string
  unit?: string
  /** In hours after the start of the period */
  from?: number
  to?: number
  step?: number
  /** The hours of the values, instead of a fixed step */
  hours?: number[]
  lineStyle?: string
  /** The hours with a missing value */
  missing?: number[]
  empty?: boolean
  scale?: number
  members?: number
}

const colors = ['#1e88e5', '#b71c1c', '#2e7d32', '#8e63b5', '#ef6c00']

/** A display configuration, and the answers of the webservice for it */
async function display(page: Page, series: TestSeries[]) {
  await page.route('**/story-fews/**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('locationIds')!
    const index = Number(key.slice(1))
    const item = series[index]
    const { from = 0, to = 168, step = 1, scale = 1, members } = item
    const at = (time: number) => {
      const [date, rest] = new Date(time).toISOString().split('T')
      return { date, time: rest.slice(0, 8) }
    }
    const events = (shift: number) =>
      item.empty
        ? []
        : (
            item.hours ??
            Array.from(
              { length: Math.floor((to - from) / step) + 1 },
              (_, n) => from + n * step,
            )
          ).map((hour) => {
            const value = Math.sin((hour + index * 5) / 9) + index * 0.1 + shift
            return {
              ...at(START + hour * HOUR),
              value: item.missing?.includes(hour)
                ? '-999'
                : (value * scale).toFixed(3),
              flag: '0',
            }
          })
    return route.fulfill({
      json: {
        timeSeries: Array.from({ length: members ?? 1 }, (_, member) => ({
          header: {
            stationName: key,
            parameterId: 'H',
            moduleInstanceId: 'module',
            units: item.unit ?? 'm',
            missVal: '-999',
            startDate: at(START),
            endDate: at(END),
            ...(members && {
              ensembleId: 'made-up',
              ensembleMemberIndex: `${member}`,
            }),
          },
          events: events(member * 0.1),
        })),
      },
    })
  })
  return series.map(({ name, lineStyle }, index) => ({
    request: `s${index}`,
    legend: name,
    type: 'line',
    lineStyle: lineStyle ?? 'solid',
    color: colors[index % colors.length],
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    yAxis: { axisPosition: 'left', axisLabel: 'Water level' },
  }))
}

const piers: TestSeries[] = [
  { name: 'Water level North Pier [1] Forecast', from: 84 },
  { name: 'Water level South Pier [1] Forecast', from: 96 },
  { name: 'Water level North Pier [1] Hindcast', to: 72 },
  { name: 'Water level South Pier [1] Hindcast', to: 84 },
]
const many = (count: number): TestSeries[] =>
  Array.from({ length: count }, (_, index) => ({
    name: `Water level Station ${index + 1} Forecast`,
  }))

const entries = (page: Page) =>
  page.locator('.chart-legend button[data-legend-entry]')
const more = (page: Page) => page.locator('[data-legend-more]')
const popover = (page: Page) => page.getByRole('dialog')
const plotOf = (page: Page) =>
  page.locator('.chart-container > svg > rect:not([data-layer])')
const valueLabels = (page: Page) =>
  page.locator('.chart-container > svg [data-cross-section-label]')

async function box(locator: Locator) {
  return (await locator.boundingBox())!
}

async function shoot(page: Page, name: string) {
  if (!shots) return
  await page.waitForTimeout(250)
  await page.getByTestId('ui-frame').screenshot({
    path: `${shots}/${name}.png`,
  })
}

/** Selects a time on a low plot, and points at the same time */
async function selectAndPoint(
  page: Page,
  component: { update: (props: object) => Promise<void> },
  props: object,
  hour: number,
) {
  const selected = new Date(START + hour * HOUR).toISOString()
  await component.update({ ...props, selected, height: '240px' })
  // Of a low plot the values are in the legend
  await expect(page.locator('[data-legend-value]').first()).toBeVisible()
  const plot = await box(plotOf(page))
  await page.mouse.move(
    plot.x + (plot.width * hour * HOUR) / (END - START),
    plot.y + 40,
  )
}

/** What the legend and the tooltip both say of a series, else the difference */
async function readState(page: Page, name: string) {
  const row = page.locator('[data-tooltip-entry]').filter({ hasText: name })
  const entry = entries(page).filter({ hasText: name })
  if ((await row.count()) !== 1) return 'no tooltip'
  const state = await row.getAttribute('data-tooltip-state')
  const tooltip = (await row.textContent())!
  const legend = (await entry.getAttribute('aria-label'))!
  const text = legend.slice(name.length + 1)
  const shown = /(-?\d+(\.\d+)?)( mm?)?( |$)/.exec(tooltip)?.[1]
  const isSame = {
    // The legend has two decimals
    value: Math.abs(Number(shown) - Number.parseFloat(text)) <= 0.0051,
    gap: text === 'no value',
    notStarted: text.startsWith('starts '),
    ended: text.startsWith('ended '),
  }[state!]
  return isSame ? state : `legend: ${legend}, tooltip: ${tooltip}`
}

test('the title has the shared name with the unit of the webservice', async ({
  mount,
  page,
}) => {
  const items = await display(page, piers)
  await mount(story, { items, selected: SELECTED })
  await expect(page.locator('.chart-legend-title')).toHaveText(
    /^Water level \[m\]$/,
  )
  await expect(entries(page)).toHaveText([
    'North Pier Forecast',
    'South Pier Forecast',
    'North Pier Hindcast',
    'South Pier Hindcast',
  ])
  await expect(more(page)).toHaveCount(0)
  // A screen reader does not come past the title
  await expect(entries(page).first()).toHaveAccessibleName(
    'North Pier Forecast, Water level North Pier [1] Forecast',
  )
  await shoot(page, 'legend-light')
  await expectNoViolations(page, '.chart-legend')
})

test('series with different units have no shared title', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { name: 'Water level North Pier', unit: 'm' },
    { name: 'Water level South Pier', unit: 'ft' },
  ])
  await mount(story, {
    items,
    selected: SELECTED,
    height: '230px',
  })
  await expect(page.locator('.chart-legend-title')).toHaveCount(0)
  // In a low plot the values are in the legend, with their own unit
  await expect(entries(page).nth(0)).toHaveAccessibleName(
    /^Water level North Pier -?\d+\.\d+ m$/,
  )
  await expect(entries(page).nth(1)).toHaveAccessibleName(
    /^Water level South Pier -?\d+\.\d+ ft$/,
  )
  await expectNoViolations(page, '.chart-legend')
  await shoot(page, 'legend-two-units-low')
})

for (const count of [1, 2, 6, 50]) {
  test(`shows only whole entries of ${count} series`, async ({
    mount,
    page,
  }) => {
    const items = await display(page, many(count))
    await mount(story, { items, selected: SELECTED, canMaximize: true })
    await expect(entries(page).first()).toBeVisible()
    await expect(page.locator('.chart-legend')).toContainText(
      count === 1 ? 'Water level Station 1 Forecast' : 'Station 1 Forecast',
    )
    await shoot(page, `legend-${count}-series`)
    const shown = await entries(page).count()
    if (shown === count) {
      await expect(more(page)).toHaveCount(0)
    } else {
      await expect(more(page)).toHaveText(`+${count - shown}`)
    }
    const legend = await box(page.locator('.chart-legend'))
    const rows = new Set<number>()
    for (const entry of await entries(page).all()) {
      const { x, y, width } = await box(entry)
      rows.add(Math.round(y))
      expect(x + width).toBeLessThanOrEqual(legend.x + legend.width)
      expect(
        await entry.evaluate((el) =>
          [...el.querySelectorAll('.tw\\:truncate')].every(
            (part) => part.scrollWidth <= part.clientWidth + 1,
          ),
        ),
      ).toBe(true)
    }
    expect(rows.size).toBeLessThanOrEqual(2)
    const plot = await box(plotOf(page))
    expect(legend.y + legend.height).toBeLessThanOrEqual(plot.y)
  })
}

test('the popover has all series and stays open while working', async ({
  mount,
  page,
}) => {
  const items = await display(page, [...piers, ...many(20)])
  await mount(story, { items, selected: '2026-12-23T18:00:00Z' })
  await more(page).click()
  const list = popover(page)
  await expect(list).toContainText('23 Dec 2026, 18:00')
  await expect(list).toContainText('Alt+click: only this one')
  const row = (name: string) => list.getByRole('button', { name })
  await expect(list.locator('button[aria-pressed]')).toHaveCount(24)
  await expect(row('Water level North Pier [1] Hindcast')).toHaveText(
    /ended 23 Dec, 00:00$/,
  )
  await expect(row('Water level South Pier [1] Forecast')).toHaveText(
    /starts 24 Dec, 00:00$/,
  )
  await expect(row('Water level North Pier [1] Forecast')).toHaveText(
    /-?\d+\.\d+$/,
  )
  await shoot(page, 'legend-popover')
  await expectNoViolations(page, '[role="dialog"]')

  const second = row('Water level South Pier [1] Forecast')
  await second.click()
  await expect(second).toHaveAttribute('aria-pressed', 'false')
  await expect(second.locator('.tw\\:line-through')).toHaveCount(1)
  await plotOf(page).hover({ force: true, position: { x: 40, y: 200 } })
  await expect(list).toBeVisible()

  await second.click({ modifiers: ['Alt'] })
  await expect(list.locator('button[aria-pressed="true"]')).toHaveCount(1)
  await expect(second).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(more(page)).toBeFocused()
  await more(page).click()
  await expect(list).toBeVisible()
  await more(page).click()
  await expect(list).toBeHidden()
})

test('works with only the keyboard, as one tab stop', async ({
  mount,
  page,
}) => {
  const items = await display(page, many(50))
  await mount(story, { items })
  const first = entries(page).first()
  await expect(first).toBeVisible()
  await expect(page.locator('.chart-legend button[tabindex="0"]')).toHaveCount(
    1,
  )
  await first.focus()
  await page.keyboard.press('Enter')
  await expect(first).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Alt+Enter')
  await expect(
    page.locator('.chart-legend button[aria-pressed="true"]'),
  ).toHaveCount(1)
  await expect(first).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('ArrowRight')
  await expect(entries(page).nth(1)).toBeFocused()
  await page.keyboard.press('End')
  await expect(more(page)).toBeFocused()
  await page.keyboard.press('Enter')
  const rows = popover(page).locator('button[aria-pressed]')
  await rows.first().focus()
  await page.keyboard.press('ArrowDown')
  await expect(rows.nth(1)).toBeFocused()
  await page.keyboard.press('Space')
  await expect(rows.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(more(page)).toBeFocused()
})

test('the values are in the legend of a low plot, else at the lines', async ({
  mount,
  page,
}) => {
  const items = await display(page, piers)
  const props = { items, selected: '2026-12-24T06:00:00Z' }
  const component = await mount(story, props)
  await expect(entries(page)).toHaveCount(4)
  await expect(page.locator('[data-legend-value]')).toHaveCount(0)
  await expect(plotOf(page)).toBeVisible()
  await expect.poll(() => valueLabels(page).count()).toBeGreaterThan(0)
  await shoot(page, 'values-large-plot')

  await component.update({ ...props, height: '240px' })
  await expect(valueLabels(page)).toHaveCount(0)
  await expect(entries(page).nth(0)).toHaveAccessibleName(
    /^North Pier Forecast -?\d+\.\d+, /,
  )
  await expect(entries(page).nth(2)).toHaveAccessibleName(
    /^North Pier Hindcast ended 23 Dec, 00:00, /,
  )
  await shoot(page, 'values-low-plot')
})

test('the legend keeps its size when the time or a value changes', async ({
  mount,
  page,
}) => {
  const items = await display(page, piers)
  const props = { items, height: '240px' }
  const component = await mount(story, {
    ...props,
    selected: '2026-12-24T06:00:00Z',
  })
  await expect(entries(page).locator('[data-legend-value]')).toHaveCount(4)
  const sizes = () =>
    page
      .locator('.chart-legend, button[data-legend-entry]')
      .evaluateAll((all) =>
        all.map((element) => {
          const { width, height } = element.getBoundingClientRect()
          return `${width.toFixed(1)}x${height.toFixed(1)}`
        }),
      )
  const before = await sizes()
  for (const selected of [
    '2026-12-20T03:00:00Z',
    '2026-12-23T03:00:00Z',
    '2026-12-25T20:00:00Z',
  ]) {
    await component.update({ ...props, selected })
    await page.waitForTimeout(100)
    expect(await sizes()).toEqual(before)
  }
  await plotOf(page).hover({ force: true, position: { x: 200, y: 40 } })
  expect(await sizes()).toEqual(before)
})

test('the tooltip says when a series starts, not its first value', async ({
  mount,
  page,
}) => {
  const items = await display(page, piers)
  await mount(story, { items })
  await expect(entries(page)).toHaveCount(4)
  const plot = await box(plotOf(page))
  // Nine hours before the forecast of the north pier
  const x = plot.x + (plot.width * 75 * HOUR) / (END - START)
  await page.mouse.move(x, plot.y + plot.height / 2)
  const row = page
    .locator('[data-tooltip-entry]')
    .filter({ hasText: 'North Pier [1] Forecast' })
  await expect(row).toHaveText(/starts 23 Dec, 12:00$/)
  await expect(row).toHaveAttribute('data-tooltip-state', 'notStarted')
  await expect(row).not.toContainText(' m')
  await shoot(page, 'tooltip')
})

test('the legend, value labels and tooltip agree for irregular series', async ({
  mount,
  page,
}) => {
  // Hourly that becomes 6-hourly, and one without any fixed step
  const slower = [
    ...Array.from({ length: 73 }, (_, hour) => hour),
    ...Array.from({ length: 11 }, (_, n) => 78 + n * 6),
  ]
  const irregular = [
    5, 6, 9, 21, 22, 40, 41, 43, 60, 75, 76, 80, 97, 99, 120, 121,
  ]
  for (const [hours, states] of [
    [slower, Array(14).fill('value')],
    [irregular, ['notStarted', 'gap', ...Array(11).fill('value'), 'ended']],
  ] as [number[], string[]][]) {
    await page.unrouteAll()
    const items = await display(page, [{ name: 'Level', hours }])
    const props = { items }
    const component = await mount(story, { ...props, height: '240px' })
    const entry = entries(page).first()
    await expect(entry).toBeVisible()
    let compared = 0
    for (const [index, hour] of [
      2, 8, 14, 20, 28, 30, 50, 73, 74, 76, 87, 90, 110, 130,
    ].entries()) {
      await selectAndPoint(page, component, props, hour)
      await expect
        .poll(() => readState(page, 'Level'), { message: `${hour}` })
        .toBe(states[index])
      const legend = (await entry.getAttribute('aria-label'))!.slice(6)

      await page.mouse.move(0, 0)
      const selected = new Date(START + hour * HOUR).toISOString()
      await component.update({ ...props, selected, height: '430px' })
      if (states[index] === 'value') {
        await expect(valueLabels(page).first()).toHaveText(
          legend.replace(' m', ''),
        )
        compared++
      } else if (states[index] !== 'ended') {
        await expect(valueLabels(page)).toHaveCount(0)
      }
    }
    expect(compared).toBeGreaterThan(5)
  }
})

test('bars have a value or say why not, like the lines', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { name: 'Rain', unit: 'mm', lineStyle: 'bar', from: 24, to: 96, step: 6 },
  ])
  const props = { items, height: '240px' }
  const component = await mount(story, {
    ...props,
    selected: '2026-12-22T00:00:00Z',
  })
  const entry = entries(page).first()
  await expect(entry).toHaveAccessibleName(/^Rain -?\d+\.\d+ mm$/)
  await shoot(page, 'legend-bars')
  await component.update({ ...props, selected: '2026-12-20T12:00:00Z' })
  await expect(entry).toHaveAccessibleName('Rain starts 21 Dec, 00:00')
  await component.update({ ...props, selected: '2026-12-24T00:01:00Z' })
  await expect(entry).toHaveAccessibleName('Rain ended 24 Dec, 00:00')
})

const dailyRain: TestSeries = {
  name: 'Daily rain',
  unit: 'mm',
  lineStyle: 'bar',
  from: 24,
  to: 120,
  step: 24,
}
const fastRain: TestSeries = {
  name: 'Fast rain',
  unit: 'mm',
  lineStyle: 'bar',
  from: 24,
  to: 96,
  step: 6,
}
for (const [title, series, hours, expected] of [
  [
    'between two steps',
    [dailyRain],
    [12, 25, 35, 37, 47, 49, 60, 119, 130],
    [['notStarted', ...Array(7).fill('value'), 'ended']],
  ],
  [
    'around a missing value',
    [{ ...dailyRain, missing: [72] }],
    [47, 49, 59, 61, 71, 73, 85],
    [['value', 'gap', 'gap', 'gap', 'gap', 'value', 'value']],
  ],
  [
    'with different steps',
    [dailyRain, fastRain],
    [12, 27, 40, 43, 47, 51, 93, 99, 130],
    [
      // Behind the fast one, over its whole day
      ['notStarted', ...Array(7).fill('value'), 'ended'],
      ['notStarted', ...Array(6).fill('value'), 'ended', 'ended'],
    ],
  ],
  [
    'next to each other',
    [fastRain, { ...fastRain, name: 'Other rain', from: 48, to: 120 }],
    [25, 49, 51, 53, 55, 59, 95, 97, 121],
    [
      [...Array(7).fill('value'), 'ended', 'ended'],
      ['notStarted', ...Array(7).fill('value'), 'ended'],
    ],
  ],
] as [string, TestSeries[], number[], string[][]][]) {
  test(`the legend has the bar that is drawn, as the tooltip: ${title}`, async ({
    mount,
    page,
  }) => {
    const items = await display(page, series)
    const props = { items }
    const component = await mount(story, { ...props, height: '240px' })
    await expect(entries(page)).toHaveCount(series.length)
    for (const [index, hour] of hours.entries()) {
      await selectAndPoint(page, component, props, hour)
      for (const [position, { name }] of series.entries()) {
        await expect
          .poll(() => readState(page, name), { message: `${name}, ${hour}` })
          .toBe(expected[position][index])
      }
    }
  })
}

test('a hidden bar series has no value', async ({ mount, page }) => {
  const items = await display(page, [dailyRain, { name: 'Level' }])
  await mount(story, { items, selected: SELECTED, height: '240px' })
  const entry = entries(page).first()
  await expect(entry).toHaveAccessibleName(/^Daily rain -?\d+\.\d+ mm$/)
  await entry.click()
  await expect(entry).toHaveAttribute('aria-pressed', 'false')
  await expect(entry).toHaveAccessibleName('Daily rain')
})

/** The pairs of value labels that are over each other */
const overlaps = (page: Page) =>
  page.locator('[data-cross-section-entry] > rect').evaluateAll((all) => {
    const boxes = all.map((element) => element.getBoundingClientRect())
    return boxes.flatMap((a, index) =>
      boxes
        .slice(index + 1)
        .filter(
          (b) =>
            a.left < b.right - 0.5 &&
            b.left < a.right - 0.5 &&
            a.top < b.bottom - 0.5 &&
            b.top < a.bottom - 0.5,
        ),
    ).length
  })

test('the values of 20 lines are in the legend of a normal chart', async ({
  mount,
  page,
}) => {
  const items = await display(page, many(20))
  await mount(story, { items, selected: SELECTED })
  await expect(entries(page).first()).toHaveAccessibleName(
    /Station 1 Forecast -?\d+\.\d+/,
  )
  await expect(valueLabels(page)).toHaveCount(0)
  await shoot(page, 'values-20-lines')

  // Also behind the button of a legend on the plot
  await mount(story, {
    items,
    selected: SELECTED,
    placement: 'upper right',
    maxLines: '2',
  })
  await expect(more(page)).toBeVisible()
  await expect(valueLabels(page)).toHaveCount(0)
  await more(page).click()
  await expect(
    popover(page).getByRole('button', { name: 'Station 20 Forecast' }),
  ).toHaveText(/-?\d+\.\d+$/)
})

test('around the limit the values stay in one place while dragging', async ({
  mount,
  page,
}) => {
  // Each starts and ends at another time
  const series = (count: number) =>
    many(count).map((item, index) => ({
      ...item,
      from: index * 4,
      to: 168 - index * 4,
    }))
  const props = { selected: SELECTED }
  let items = await display(page, series(12))
  await mount(story, { ...props, items })
  await expect(entries(page).first()).toBeVisible()
  // As many as fit, as a label is 22.4px high
  const limit = Math.floor((await box(plotOf(page))).height / 22.4)
  const places = new Map<number, string>()
  for (const count of [limit, limit + 1]) {
    await page.unrouteAll()
    items = await display(page, series(count))
    const component = await mount(story, { ...props, items })
    await expect(entries(page).first()).toBeVisible()
    await expect(page.locator('[data-cross-section-point]')).not.toHaveCount(0)
    const where = async () => {
      const inLegend = (await page.locator('[data-legend-value]').count()) > 0
      const atLines = (await valueLabels(page).count()) > 0
      return `${inLegend ? 'legend' : ''}${atLines ? 'lines' : ''}`
    }
    const seen = new Set<string>()
    const points = new Set<number>()
    for (let hour = 84; hour >= 4; hour -= 5) {
      const selected = new Date(START + hour * HOUR).toISOString()
      await component.update({ items, selected })
      await page.waitForTimeout(40)
      seen.add(await where())
      points.add(await page.locator('[data-cross-section-point]').count())
      expect(await overlaps(page), `${count} at ${hour}`).toBe(0)
    }
    // The number of series with a value did change
    expect(points.size).toBeGreaterThan(5)
    expect([...seen]).toHaveLength(1)
    places.set(count, [...seen][0])
  }
  expect([...places.values()]).toEqual(['lines', 'legend'])
})

test('the tooltip of many series has those with a value first', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { name: 'Ended first', to: 20 },
    ...many(30),
  ])
  await mount(story, { items })
  await expect(more(page)).toBeVisible()
  await plotOf(page).hover({ force: true })
  const tooltip = page.locator('.fews-chart-tooltip').first()
  const rows = tooltip.locator('[data-tooltip-entry]')
  await expect(rows.first()).toContainText('Station 1 Forecast')
  await expect(tooltip).toContainText(/and \d+ more/)
  const shown = await rows.count()
  expect(shown).toBeLessThanOrEqual(15)
  await expect(tooltip).toContainText(`and ${31 - shown} more`)
  const area = await box(tooltip)
  const { width, height } = page.viewportSize()!
  expect(area.x).toBeGreaterThanOrEqual(0)
  expect(area.y).toBeGreaterThanOrEqual(0)
  expect(area.x + area.width).toBeLessThanOrEqual(width)
  expect(area.y + area.height).toBeLessThanOrEqual(height)
  await shoot(page, 'tooltip-many-series')
})

test('German texts', async ({ mount, page }) => {
  const items = await display(page, [...piers, ...many(20)])
  await mount(story, {
    items,
    selected: '2026-12-23T06:00:00Z',
    locale: 'de',
  })
  await more(page).click()
  await expect(popover(page)).toContainText('beginnt 23. Dez., 12:00')
  await expect(popover(page)).toContainText('beendet 23. Dez., 00:00')
  await expect(popover(page)).toContainText('Alt+Klick: nur diese')
})

test('dark theme, all ended, one hidden', async ({ mount, page }) => {
  const items = await display(
    page,
    piers.map(({ name }) => ({ name, to: 60 })),
  )
  await mount(story, {
    items,
    selected: SELECTED,
    height: '240px',
    theme: 'dark',
  })
  await expect(entries(page)).toHaveCount(4)
  await entries(page).first().click()
  await expect(entries(page).first()).toHaveAttribute('aria-pressed', 'false')
  await expect(entries(page).nth(1)).toHaveAccessibleName(/ended 22 Dec, 12:00/)
  await shoot(page, 'legend-dark-low')
  await expectNoViolations(page, '.chart-legend')
})

test('identical, long and unshared names, no values and an ensemble', async ({
  mount,
  page,
}) => {
  const long = 'Discharge at a station with a very long made-up name '
  const items = await display(page, [
    { name: 'Level' },
    { name: 'Level' },
    { name: `${long.repeat(3)}Forecast` },
    { name: 'Wind', empty: true },
    { name: 'Surge spread', members: 5 },
    { name: 'Irregular', step: 7 },
  ])
  await mount(story, { items, selected: SELECTED, width: '340px' })
  await expect(page.locator('.chart-legend-title')).toHaveCount(0)
  await expect(entries(page).first()).toBeVisible()
  await shoot(page, 'legend-mixed-names')
  await more(page).click()
  await expect(popover(page).getByRole('button', { name: 'Wind' })).toHaveText(
    /no value$/,
  )
  await expect(popover(page)).toContainText(long.trim())
  await shoot(page, 'legend-mixed-names-popover')
})

test('the plot does not move with the time when entries have units', async ({
  mount,
  page,
}) => {
  const units = ['MW', 'mm/h', 'm³/s', 'W/m²']
  const items = await display(
    page,
    units.map((unit, index) => ({
      name: ['Power', 'Rain', 'Discharge', 'Radiation'][index],
      unit,
      scale: 12,
      to: 100 + index * 9,
    })),
  )
  const props = { items, height: '240px' }
  const component = await mount(story, { ...props, selected: SELECTED })
  await expect(entries(page).first()).toBeVisible()
  const state = async () =>
    `${await entries(page).count()} ${(await box(plotOf(page))).y}`
  for (let width = 380; width <= 400; width++) {
    const states = new Set<string>()
    for (const hour of [0, 14, 28, 60, 104, 160]) {
      const selected = new Date(START + hour * HOUR).toISOString()
      await component.update({ ...props, width: `${width}px`, selected })
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => setTimeout(resolve, 20)),
            ),
          ),
      )
      states.add(await state())
      const rows = await entries(page).evaluateAll(
        (all) => new Set(all.map((el) => el.getBoundingClientRect().top)).size,
      )
      expect(rows).toBeLessThanOrEqual(2)
    }
    expect([...states], `${width}px`).toHaveLength(1)
  }
})

test('a name longer than the row does not hide the ones after it', async ({
  mount,
  page,
}) => {
  const long =
    'Discharge at a station with a very long made-up name upstream of the old harbour near the northern breakwater'
  const items = await display(
    page,
    ['Alpha', long, 'Bravo', 'Charlie'].map((name) => ({ name })),
  )
  await mount(story, { items, width: '500px' })
  await expect(entries(page)).toHaveCount(4)
  await expect(more(page)).toHaveCount(0)
  const second = entries(page).nth(1)
  const shown = await second.locator('[data-legend-name]').innerText()
  await expect(second).toHaveAccessibleName(`${shown} breakwater, ${long}`)
  // Whole words, and not cut off again by the browser
  expect(long.startsWith(`${shown} `)).toBe(true)
  expect(
    await second
      .locator('[data-legend-name]')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true)
  await shoot(page, 'legend-long-name')
  await expectNoViolations(page, '.chart-legend')
  await second.hover()
  await expect(page.getByRole('tooltip')).toContainText(long)
})

test('has no values in the legend when the time is out of view', async ({
  mount,
  page,
}) => {
  const items = await display(page, piers)
  await mount(story, { items, selected: SELECTED, height: '240px' })
  const first = entries(page).first()
  await expect(first).toHaveAccessibleName(/Forecast -?\d+\.\d+, /)
  const plot = await box(plotOf(page))
  await page.mouse.move(plot.x + 50, plot.y + 30)
  await page.mouse.down()
  await page.mouse.move(plot.x + 200, plot.y + 30, { steps: 5 })
  await page.mouse.up()
  await expect(first).toHaveAccessibleName(
    'North Pier Forecast, Water level North Pier [1] Forecast',
  )
  // The legend keeps its size, so the plot does not move
  expect((await box(plotOf(page))).y).toBe(plot.y)
  await page.getByRole('button', { name: /^Reset zoom/ }).click()
  await expect(first).toHaveAccessibleName(/Forecast -?\d+\.\d+, /)
})

test('Escape closes the popovers of two charts, wherever the focus is', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1000 })
  const items = await display(page, many(8))
  await mount(story, { items, charts: 2, height: '900px', width: '420px' })
  const charts = page.locator('.chart-v5')
  // The lower one first, as the popover of the upper one covers its button
  await charts.nth(1).locator('[data-legend-more]').click()
  await expect(popover(page)).toHaveCount(1)
  await charts.nth(0).locator('[data-legend-more]').click()
  await expect(popover(page)).toHaveCount(2)
  // Each works on its own chart
  const row = popover(page).first().locator('button[aria-pressed]').first()
  await row.click()
  await expect(
    charts.nth(0).locator('[data-legend-entry][aria-pressed="false"]'),
  ).toHaveCount(1)
  await expect(
    charts.nth(1).locator('[data-legend-entry][aria-pressed="false"]'),
  ).toHaveCount(0)

  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await page.keyboard.press('Escape')
  await expect(popover(page)).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(popover(page)).toHaveCount(0)
})

test('at 320px one tap opens the whole period again', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 })
  const items = await display(page, piers)
  await mount(story, { items, selected: SELECTED, width: '320px' })
  await expect(entries(page).first()).toBeVisible()
  const plot = await box(plotOf(page))
  await page.mouse.move(plot.x + 50, plot.y + 100)
  await page.mouse.down()
  await page.mouse.move(plot.x + 180, plot.y + 100, { steps: 5 })
  await page.mouse.up()
  const reset = page.getByRole('button', { name: /^Reset zoom, showing/ })
  await expect(reset).toBeVisible()
  await expect
    .poll(async () => {
      const [button, area] = [await box(reset), await box(plotOf(page))]
      return (
        button.x >= area.x && button.x + button.width <= area.x + area.width
      )
    })
    .toBe(true)
  // Only the icon, as the period is wider than the plot
  expect((await box(reset)).width).toBeLessThan(80)
  await shoot(page, 'narrow-320-zoomed')
  await reset.click()
  await expect(reset).toHaveCount(0)
})

for (const [height, count] of [
  ['430px', 4],
  ['200px', 4],
  ['430px', 30],
] as const) {
  test(`a legend of ${count} on a plot of ${height} is clear of the reset button`, async ({
    mount,
    page,
  }) => {
    const items = await display(page, many(count))
    await mount(story, {
      items,
      selected: SELECTED,
      height,
      placement: 'upper right',
      maxLines: 'All',
    })
    const legend = page.locator('.chart-legend')
    await expect(legend).toBeVisible()
    const plot = await box(plotOf(page))
    const y = plot.y + plot.height - 12
    await page.mouse.move(plot.x + 100, y)
    await page.mouse.down()
    await page.mouse.move(plot.x + 300, y, { steps: 5 })
    await page.mouse.up()
    const reset = page.getByRole('button', { name: /^Reset zoom/ })
    await expect(reset).toBeVisible()
    await expect
      .poll(async () => {
        const [a, b] = [await box(legend), await box(reset)]
        return a.y + a.height <= b.y || a.x >= b.x + b.width
      })
      .toBe(true)
    await shoot(page, `overlay-${height}-${count}`)
  })
}

test('a legend on a low plot is a button when it covers much of it', async ({
  mount,
  page,
}) => {
  const isButton = async (count: number, height: string) => {
    const items = await display(page, many(count))
    await mount(story, { items, height, placement: 'upper right' })
    await expect(page.locator('.chart-legend button').first()).toBeVisible()
    const legend = await box(page.locator('.chart-legend'))
    const plot = await box(plotOf(page))
    await page.unrouteAll()
    // One row is fine on any plot
    if (count > 1 && plot.height < 200) {
      expect(legend.height).toBeLessThanOrEqual(34)
    }
    return (await more(page).count()) === 1
  }
  expect(await isButton(1, '190px')).toBe(false)
  expect(await isButton(2, '190px')).toBe(true)
  expect(await isButton(2, '430px')).toBe(false)
})

test('the popover stays closed after a time without a button', async ({
  mount,
  page,
}) => {
  const items = await display(page, many(2))
  const props = { items, placement: 'upper right' }
  const component = await mount(story, { ...props, height: '190px' })
  await more(page).click()
  await expect(popover(page)).toBeVisible()

  await component.update({ ...props, height: '430px' })
  await expect(entries(page)).toHaveCount(2)
  await expect(popover(page)).toHaveCount(0)

  await component.update({ ...props, height: '190px' })
  await expect(more(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(popover(page)).toHaveCount(0)
})

test('the focus stays in a legend that changes between button and list', async ({
  mount,
  page,
}) => {
  const items = await display(page, many(2))
  const props = { items, placement: 'upper right' }
  const component = await mount(story, { ...props, height: '430px' })
  const second = entries(page).nth(1)
  await second.focus()

  await component.update({ ...props, height: '190px' })
  await expect(more(page)).toBeFocused()

  await component.update({ ...props, height: '430px' })
  await expect(entries(page).first()).toBeFocused()

  // From a series in the popover to the same one in the list
  await component.update({ ...props, height: '190px' })
  await expect(more(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await popover(page).locator('button[aria-pressed]').nth(1).focus()
  await component.update({ ...props, height: '430px' })
  await expect(popover(page)).toHaveCount(0)
  await expect(second).toBeFocused()

  // The focus elsewhere stays there
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await component.update({ ...props, height: '190px' })
  await expect(more(page)).toBeVisible()
  await expect(more(page)).not.toBeFocused()
})

for (const width of [390, 320]) {
  for (const [height, placement] of [
    ['240px', 'upper right'],
    ['240px', 'upper left'],
    ['430px', 'upper right'],
  ]) {
    test(`the legend at the ${placement} of ${width} by ${height} is clear of the message about a failed series`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      const items = await display(page, many(3))
      await page.route('**/story-fews/**locationIds=s1**', (route) =>
        route.fulfill({ status: 500 }),
      )
      await mount(story, { items, height, placement, width: `${width}px` })
      const retry = page.getByRole('button', { name: 'Try again' })
      await expect(retry).toBeVisible()
      const legend = page.locator('.chart-legend')
      await expect(legend).toBeVisible()
      await expect
        .poll(async () => {
          const [a, b] = [await box(retry), await box(legend)]
          return b.y - (a.y + a.height)
        })
        .toBeGreaterThanOrEqual(0)
      const [plot, list] = [await box(plotOf(page)), await box(legend)]
      expect(list.y).toBeGreaterThanOrEqual(plot.y)
      expect(list.y + list.height).toBeLessThanOrEqual(plot.y + plot.height)
      await shoot(page, `failed-${width}-${height}-${placement}`)
    })
  }
}

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 420, height: 800 } })

  test('the popover has a way to show only one series', async ({
    mount,
    page,
  }) => {
    const items = await display(page, piers.slice(0, 2))
    await mount(story, {
      items,
      selected: SELECTED,
      width: '380px',
      density: 'touch',
    })
    await page.evaluate(() => {
      document.documentElement.dataset.density = 'touch'
    })
    test.skip(
      !(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)),
      'the browser has a mouse',
    )
    await more(page).tap()
    await popover(page)
      .getByRole('button', { name: 'Only Water level South Pier [1] Forecast' })
      .tap()
    await expect(
      popover(page).locator('button[aria-pressed="true"]'),
    ).toHaveCount(1)
    await shoot(page, 'touch-popover')
  })
})
