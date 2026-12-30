import { expect, test, type Page } from '@playwright/test'
import { useFingers } from './fingers'

/**
 * What a small plot says without a touch: the values now in the legend, and the
 * highest forecast values in the plot
 */

const story = 'charts/v5/ChartLegendV5/DisplayLegend'
const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 29)
/** 62 hours and 20 minutes after the start */
const NOW = '2026-12-31T14:20:00Z'
const PERIOD = ['2026-12-29T00:00:00Z', '2027-01-03T00:00:00Z']
const HOURS = 120
const PEAK = 94
const colors = ['#1e88e5', '#b71c1c', '#2e7d32', '#8e63b5', '#ef6c00']
const shots = process.env.TOUCH_SHOTS

test.use({ hasTouch: true, isMobile: true, reuseContext: false } as never)
test.use({ viewport: { width: 390, height: 844 } })

interface TestSeries {
  name: string
  unit?: string
  /** In hours after the start of the period */
  from?: number
  to?: number
  step?: number
  /** In the header, when some of the time steps are left out */
  headerStep?: number
  value: (hour: number) => number | null
  members?: number
  valueType?: string
  parameter?: string
  thresholds?: { value: number; label: string; color: string }[]
  lineStyle?: string
}

/** One peak on 1 January at 22:00 */
const wave =
  (top = 5.3, low = 0.8, width = 14) =>
  (hour: number) =>
    low + (top - low) * Math.exp(-(((hour - PEAK) / width) ** 2))

/** The same peak at another time */
const shifted = (by: number) => (hour: number) => wave()(hour - by)

const FORECAST: TestSeries = {
  name: 'Discharge Example Weir Forecast',
  from: 60,
  value: wave(),
}
/** Until six hours before now */
const MEASURED: TestSeries = {
  name: 'Discharge Example Weir Measured',
  to: 56,
  value: () => 0.7,
}

async function display(page: Page, series: TestSeries[]) {
  // Now does not move
  await page.clock.setFixedTime(NOW)
  const at = (hour: number) => {
    const time = new Date(START + hour * HOUR).toISOString()
    return { date: time.slice(0, 10), time: time.slice(11, 19) }
  }
  await page.unroute('**/story-fews/**')
  await page.route('**/story-fews/**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('locationIds')!
    const item = series[Number(key.slice(1))]
    const { from = 0, to = HOURS, step = 1, members } = item
    return route.fulfill({
      json: {
        timeSeries: Array.from({ length: members ?? 1 }, (_, member) => ({
          header: {
            type: item.valueType ?? 'instantaneous',
            stationName: key,
            parameterId: item.parameter ?? 'Q',
            moduleInstanceId: 'module',
            timeStep: {
              unit: 'second',
              multiplier: `${(item.headerStep ?? step) * 3600}`,
            },
            units: item.unit ?? 'm3/s',
            missVal: '-999',
            startDate: at(from),
            endDate: at(to),
            ...(members && {
              ensembleId: 'made-up',
              ensembleMemberIndex: `${member}`,
            }),
          },
          events: Array.from(
            { length: Math.floor((to - from) / step) + 1 },
            (_, index) => {
              const hour = from + index * step
              const value = item.value(hour)
              return {
                ...at(hour),
                value:
                  value === null ? '-999' : (value + member * 0.1).toFixed(3),
                flag: '0',
              }
            },
          ),
        })),
      },
    })
  })
  return series.map(({ name, lineStyle, thresholds }, index) => ({
    request: `s${index}`,
    legend: name,
    type: 'line',
    lineStyle: lineStyle ?? 'solid',
    color: colors[index % colors.length],
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    thresholds,
    yAxis: { axisPosition: 'left', axisLabel: 'Discharge' },
  }))
}

const T0 = '2026-12-31T12:00:00Z'
const PEAK_TEXT = '5.30 · 1 Jan, 22:00'
const phone = {
  width: '358px',
  height: '300px',
  density: 'touch',
  now: NOW,
  period: PERIOD,
}
/** So wide that all values fit in any font, and as low as on a phone */
const wide = { ...phone, width: '700px', height: '260px' }
const WIDE_VIEWPORT = { width: 760, height: 844 }

const legend = (page: Page) => page.locator('.chart-legend')
const entry = (page: Page, name: string) =>
  page
    .locator('.chart-legend button[data-legend-entry]')
    .filter({ hasText: name })
const values = (page: Page) =>
  legend(page).locator('[role="toolbar"] [data-legend-value]')
const label = (page: Page) => page.locator('[data-highest-label]')
const line = (page: Page) => page.locator('[data-layer="crosshair"]')
const list = (page: Page) => page.getByRole('dialog')
const plot = (page: Page) =>
  page.locator('.chart-container > svg > rect:not([data-layer])')

/** Once the layout is done, which takes a few frames after the chart is there */
async function settle(page: Page) {
  await expect(plot(page)).toBeVisible()
  let known = ''
  await expect(async () => {
    const previous = known
    await page.waitForTimeout(100)
    known = await page.locator('.chart-v5').evaluate((chart) => chart.outerHTML)
    expect(known === previous).toBe(true)
  }).toPass()
}

/** What a legend shows: each value also has a hidden text, for its room */
const expectValues = (page: Page, texts: string[]) =>
  expect(values(page)).toHaveText(texts, { useInnerText: true })

async function place(page: Page, x: number, y = 0.5) {
  const box = (await plot(page).boundingBox())!
  return { x: box.x + x * box.width, y: box.y + y * box.height }
}

/** What a label lies over or is too close to, and where it is */
const getLabels = (page: Page) =>
  page.locator('.chart-container').evaluate((container) => {
    const labels = [
      ...container.parentElement!.querySelectorAll('[data-highest-label]'),
    ]
    const svg = container.querySelector('svg')!
    const area = svg
      .querySelector(':scope > rect:not([data-layer])')!
      .getBoundingClientRect()
    const others = [
      ...svg.querySelectorAll('text, [data-mark="rule"]'),
      ...document.querySelectorAll('.chart-legend, .chart-reset-zoom'),
    ].filter((element) => element.getBoundingClientRect().width > 0)
    const lines = [...svg.querySelectorAll('path')].filter(
      (path) => path.getAttribute('fill') === 'none' && path.getTotalLength(),
    )
    return labels.map((element) => {
      const box = element.querySelector('text')!.getBoundingClientRect()
      const dot = element.querySelector('circle')!.getBoundingClientRect()
      const isOver = (other: DOMRect) =>
        box.left < other.right &&
        other.left < box.right &&
        box.top + 1 < other.bottom &&
        other.top < box.bottom - 1
      const crossed = lines.filter((path) => {
        const matrix = path.getScreenCTM()!
        const length = path.getTotalLength()
        for (let at = 0; at <= length; at += 1) {
          const { x, y } = path.getPointAtLength(at).matrixTransform(matrix)
          if (isOver(new DOMRect(x, y, 0.1, 0.1))) return true
        }
        return false
      })
      return {
        over: others
          .filter((other) => isOver(other.getBoundingClientRect()))
          .map((other) => other.textContent || other.tagName),
        crossed: crossed.length,
        isInChart:
          box.left >= 0 &&
          box.right <= document.documentElement.clientWidth &&
          box.bottom <= area.bottom,
        middle: dot.x + dot.width / 2 - area.left,
        part: (dot.x + dot.width / 2 - area.left) / area.width,
      }
    })
  })

test('the legend has the values now until there is another time', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(WIDE_VIEWPORT)
  const items = await display(page, [FORECAST, MEASURED])
  const component = await mount(story, { ...wide, items })
  await expectValues(page, ['0.82 now', '0.70 · 08:00'])
  await expect(entry(page, 'Forecast')).toHaveAccessibleName(/0\.82 now/)
  await expect(label(page)).toHaveText(PEAK_TEXT)

  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.25))
  await expect(line(page)).toBeVisible()
  await expectValues(page, ['–', '0.70'])
  await expect(label(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(line(page)).toBeHidden()
  await expectValues(page, ['0.82 now', '0.70 · 08:00'])
  await expect(label(page)).toHaveText(PEAK_TEXT)

  // A chosen time
  await component.update({ ...wide, items, selected: '2027-01-01T22:00:00Z' })
  await expect(entry(page, 'Forecast')).toContainText('5.30')
  await expect(legend(page)).not.toContainText(/now/i)
  await expect(label(page)).toHaveCount(0)
})

test('a value of another day has its day', async ({ mount, page }) => {
  await page.setViewportSize(WIDE_VIEWPORT)
  const items = await display(page, [FORECAST, { ...MEASURED, to: 30 }])
  await mount(story, { ...wide, items })
  await expectValues(page, ['0.82 now', '0.70 · 30 Dec, 06:00'])
})

test('uses the numbers and the words of the language', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(WIDE_VIEWPORT)
  const items = await display(page, [FORECAST, MEASURED])
  await mount(story, { ...wide, items, locale: 'de' })
  await expectValues(page, ['jetzt 0,82', '0,70 · 08:00'])
  await expect(label(page)).toHaveText(/^5,30 · 1\. Jan/)
})

test('the list of all series has them too, also without room in the legend', async ({
  mount,
  page,
}) => {
  const items = await display(page, [FORECAST, MEASURED])
  await mount(story, { ...phone, width: '200px', items })
  await page.locator('[data-legend-more]').tap()
  await expect(list(page).locator('[data-legend-list-time]')).toHaveText(
    /^Now · 31 Dec 2026, 14:20/,
  )
  const row = (name: string) =>
    list(page).locator('[data-legend-item]').filter({ hasText: name })
  await expect(row('Forecast')).toContainText('0.8')
  await expect(row('Measured')).toContainText('0.7')
  await expect(row('Measured').locator('[data-legend-own-time]')).toHaveText(
    '31 Dec, 08:00',
  )
})

test('no value makes a legend higher or a name shorter', async ({
  mount,
  page,
}) => {
  const more = ['Upper stretch', 'Lower stretch', 'Hindcast'].map((name) => ({
    ...FORECAST,
    name: `Discharge Example Weir ${name}`,
  }))
  const items = await display(page, [FORECAST, MEASURED, ...more])
  const component = await mount(story, { ...phone, items })
  const measure = async (props: object) => {
    await component.update({ ...phone, items, ...props })
    await settle(page)
    const { height } = (await legend(page).boundingBox())!
    const names = await legend(page)
      .locator('[role="toolbar"] [data-legend-name]')
      .allTextContents()
    return { height, names }
  }
  let count = 0
  for (const width of [366, 342, 318, 294, 270, 246, 222, 200]) {
    const size = { width: `${width}px` }
    // A time of FEWS that is out of view, so there are no values
    const without = await measure({ ...size, now: '2027-02-01T00:00:00Z' })
    await expect(values(page)).toHaveCount(0)
    expect(await measure(size), `at ${width}`).toEqual(without)
    count += await values(page).count()
    const title = page.locator('[data-legend-time]')
    const texts = await values(page).allInnerTexts()
    // Never a number without its time
    const isInTitle = (await title.count()) > 0
    for (const text of texts) {
      expect(isInTitle || /now|·/.test(text), text).toBe(true)
    }
  }
  expect(count).toBeGreaterThan(0)
})

test('says when it still rises, or when there can be a higher value', async ({
  mount,
  page,
}) => {
  const component = await mount(story, {
    ...phone,
    items: await display(page, [{ ...FORECAST, to: 84 }]),
  })
  await expect(label(page)).toHaveText(/^\d\.\d\d · still rising$/)
  await component.unmount()
  const thinned = { ...FORECAST, to: 118, step: 2, headerStep: 1 }
  await mount(story, { ...phone, items: await display(page, [thinned]) })
  await expect(label(page)).toHaveText(`about ${PEAK_TEXT}`)
})

test.describe('no label', () => {
  const low = [{ value: 0.5, label: 'Low water', color: '#c62828' }]
  const cases: [string, TestSeries, object?][] = [
    ['sums', { ...FORECAST, valueType: 'accumulative', unit: 'mm' }],
    ['bars', { ...FORECAST, lineStyle: 'bar' }],
    ['directions', { ...FORECAST, unit: 'deg', parameter: 'Wind.dir' }],
    ['an ensemble', { ...FORECAST, members: 4 }],
    ['levels for low water only', { ...FORECAST, thresholds: low }],
    ['a low plot', FORECAST, { height: '180px' }],
    ['a large plot', FORECAST, { width: '700px', height: '500px' }],
    ['now out of view', FORECAST, { now: '2027-02-01T00:00:00Z' }],
  ]
  for (const [name, series, props] of cases) {
    test(`for ${name}`, async ({ mount, page }) => {
      const items = await display(page, [series])
      await mount(story, { ...phone, items, ...props })
      await settle(page)
      await expect(label(page)).toHaveCount(0)
    })
  }
})

const levels = (...all: number[]) =>
  all.map((value) => ({ value, label: `Level ${value}`, color: '#c62828' }))
const second: TestSeries = {
  ...FORECAST,
  name: 'Discharge Example Weir Upper',
  value: wave(3.4, 1.5, 9),
}

for (const width of [390, 320]) {
  test(`the label is free of everything else, at ${width}`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    const size = { ...phone, width: `${width - 32}px`, height: '330px', t0: T0 }
    const plots: [string, TestSeries[], number?][] = [
      ['one series', [FORECAST, MEASURED], 1],
      ['two series', [FORECAST, second]],
      ['a level above it', [{ ...FORECAST, thresholds: levels(5.6) }]],
      ['a level under it', [{ ...FORECAST, thresholds: levels(5.1) }]],
      [
        'levels all over the plot',
        [{ ...FORECAST, thresholds: levels(4.6, 5, 5.4, 5.8, 6.2) }],
      ],
      ['a peak right after now', [{ ...FORECAST, value: shifted(-28) }]],
      ['a peak at the end', [{ ...FORECAST, value: shifted(24) }]],
      ['a wide peak', [{ ...FORECAST, value: wave(5.3, 0.8, 60) }]],
    ]
    let count = 0
    for (const [name, series, expected] of plots) {
      const items = await display(page, series)
      const component = await mount(story, { ...size, items })
      await settle(page)
      const labels = await getLabels(page)
      count += labels.length
      if (expected) expect(labels, name).toHaveLength(expected)
      for (const { over, crossed, isInChart } of labels) {
        expect({ name, over, crossed, isInChart }).toEqual({
          name,
          over: [],
          crossed: 0,
          isInChart: true,
        })
      }
      if (shots)
        await page.screenshot({
          path: `${shots}/${width}-${name.replaceAll(' ', '-')}.png`,
        })
      await component.unmount()
    }
    expect(count).toBeGreaterThan(3)
  })
}

test('stays where it is while time passes, and follows new values', async ({
  mount,
  page,
}) => {
  const items = await display(page, [FORECAST, MEASURED])
  const component = await mount(story, { ...phone, items })
  await expect(label(page)).toHaveText(PEAK_TEXT)
  await settle(page)
  const getPlace = () => label(page).locator('text').boundingBox()
  const before = await getPlace()
  const legendBox = await legend(page).boundingBox()
  for (const minute of [21, 22, 23]) {
    await component.update({
      ...phone,
      items,
      now: `2026-12-31T14:${minute}:00Z`,
    })
    await settle(page)
    expect(await getPlace()).toEqual(before)
    expect(await legend(page).boundingBox()).toEqual(legendBox)
  }

  // Another forecast, of a longer period
  await display(page, [{ ...FORECAST, value: wave(7) }, MEASURED])
  await component.update({
    ...phone,
    items,
    period: [PERIOD[0], '2027-01-03T01:00:00Z'],
  })
  await expect(label(page)).toHaveText('7.00 · 1 Jan, 22:00')
})

test('follows the series and the part of the period that are shown', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(WIDE_VIEWPORT)
  const items = await display(page, [FORECAST, MEASURED])
  await mount(story, { ...wide, items })
  await expect(label(page)).toHaveText(PEAK_TEXT)
  await entry(page, 'Forecast').tap()
  await expect(label(page)).toHaveCount(0)
  await expectValues(page, ['0.70 · 08:00'])
  await entry(page, 'Forecast').tap()
  await expect(label(page)).toHaveText(PEAK_TEXT)

  const fingers = await useFingers(page)
  // Around the time of now: the highest value is no longer in view
  await fingers.drag(
    [await place(page, 0.45), await place(page, 0.55)],
    [await place(page, 0.1), await place(page, 0.9)],
  )
  await expect(page.locator('.chart-reset-zoom')).toBeVisible()
  await expect(label(page)).not.toHaveText(PEAK_TEXT)
  await page.locator('.chart-reset-zoom').tap()
  await expect(label(page)).toHaveText(PEAK_TEXT)
})

test.describe('with a mouse', () => {
  test.use({ hasTouch: false, isMobile: false })

  test('a small plot stays as it is', async ({ mount, page }) => {
    const items = await display(page, [FORECAST, MEASURED])
    await mount(story, { ...wide, density: 'compact', items })
    await expect(entry(page, 'Forecast')).toBeVisible()
    await settle(page)
    await expect(values(page)).toHaveCount(0)
    await expect(label(page)).toHaveCount(0)
    await expect(legend(page)).not.toContainText(/now/i)
  })
})

for (const theme of ['light', 'dark']) {
  for (const width of [390, 320]) {
    test(`images at ${width}, ${theme}`, async ({ mount, page }) => {
      test.skip(!shots, 'only on request')
      const cases: [string, TestSeries[], object?][] = [
        ['1-value-and-highest', [FORECAST, MEASURED]],
        ['2-levels', [{ ...FORECAST, thresholds: levels(3, 6.4) }, MEASURED]],
        ['3-two-series', [FORECAST, second]],
        ['4-rising', [{ ...FORECAST, to: 86 }, MEASURED]],
        [
          '5-left-out',
          [
            { ...FORECAST, thresholds: levels(4.6, 5, 5.4, 5.8, 6.2) },
            MEASURED,
          ],
        ],
      ]
      for (const [name, series, props] of cases) {
        const items = await display(page, series)
        const component = await mount(story, {
          ...phone,
          width: `${width - 32}px`,
          height: '340px',
          t0: T0,
          theme,
          items,
          ...props,
        })
        await page.evaluate((value) => {
          document.documentElement.dataset.theme = value
          document.documentElement.dataset.density = 'touch'
        }, theme)
        await settle(page)
        await page.screenshot({
          path: `${shots}/G-${name}-${theme}-${width}.png`,
          clip: { x: 0, y: 0, width, height: 400 },
        })
        await component.unmount()
      }
    })
  }
}
