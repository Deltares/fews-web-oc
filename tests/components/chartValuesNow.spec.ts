import { expect, test, type Page } from '@playwright/test'
import { mockDashboardWebService } from './dashboardMocks'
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
  /** The hour of its forecast date */
  forecastDate?: number
  /** What a request gets in place of the values */
  answer?: 'none' | 'error'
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

/** The answers of the webservice from now on */
async function answerWith(page: Page, series: TestSeries[]) {
  const at = (hour: number) => {
    const time = new Date(START + hour * HOUR).toISOString()
    return { date: time.slice(0, 10), time: time.slice(11, 19) }
  }
  await page.unroute('**/story-fews/**')
  await page.route('**/story-fews/**', async (route) => {
    const query = new URL(route.request().url()).searchParams
    const key = query.get('locationIds')!
    const isAsked = (time: number) =>
      time >= Date.parse(query.get('startTime')!) &&
      time <= Date.parse(query.get('endTime')!)
    const item = series[Number(key.slice(1))]
    const { from = 0, to = HOURS, step = 1, members } = item
    if (item.answer === 'none') return
    if (item.answer === 'error') return route.fulfill({ status: 500 })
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
            ...(item.forecastDate !== undefined && {
              forecastDate: at(item.forecastDate),
            }),
            ...(members && {
              ensembleId: 'made-up',
              ensembleMemberIndex: `${member}`,
            }),
          },
          events: Array.from(
            { length: Math.floor((to - from) / step) + 1 },
            (_, index) => from + index * step,
          )
            .filter((hour) => isAsked(START + hour * HOUR))
            .map((hour) => {
              const value = item.value(hour)
              return {
                ...at(hour),
                value:
                  value === null ? '-999' : (value + member * 0.1).toFixed(3),
                flag: '0',
              }
            }),
        })),
      },
    })
  })
}

/** A display configuration, and the answers of the webservice for it */
async function display(page: Page, series: TestSeries[]) {
  // Now does not move
  await page.clock.setFixedTime(NOW)
  await answerWith(page, series)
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
  await expect(plot(page).first()).toBeVisible()
  let known = ''
  await expect(async () => {
    const previous = known
    await page.waitForTimeout(100)
    known = await page
      .locator('.chart-v5')
      .evaluateAll((all) => all.map((chart) => chart.outerHTML).join())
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

test('uses the words of the language, and numbers as the axis has them', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(WIDE_VIEWPORT)
  const items = await display(page, [FORECAST, MEASURED])
  await mount(story, { ...wide, items, locale: 'de' })
  await expectValues(page, ['jetzt 0.82', '0.70 · 08:00'])
  await expect(label(page)).toHaveText(/^5\.30 · 1\. Jan/)
  const fingers = await useFingers(page)
  await fingers.tap(await place(page, 0.25))
  await expect(line(page)).toBeVisible()
  await expectValues(page, ['–', '0.70'])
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

const SIDES = [
  ['short', ['Fc', 'Obs', 'Tide']],
  [
    'long',
    [
      'Discharge Example Weir Forecast upper stretch',
      'Discharge Example Weir Measured',
      'Discharge Example Weir Forecast lower stretch',
      'Discharge Example Weir Hindcast',
    ],
  ],
  ['different', ['Water level at sea', 'Obs', 'Astronomical tide', 'Fc']],
] as const
for (const [kind, names] of SIDES) {
  for (const hasLevels of [false, true]) {
    test(`the plot is as high as without values, with ${kind} names${hasLevels ? ' and levels' : ''}`, async ({
      mount,
      page,
    }) => {
      const items = await display(
        page,
        names.map((name) => ({
          ...(name.endsWith('Obs') || name.endsWith('Measured')
            ? MEASURED
            : FORECAST),
          name,
          thresholds: hasLevels
            ? [{ value: 5.6, label: 'Alarm', color: '#c62828' }]
            : undefined,
        })),
      )
      await page.setViewportSize({ width: 560, height: 844 })
      /** At each width: the height of the legend, its names and the plot */
      const measure = async (now: string) => {
        const component = await mount(story, { ...phone, items, now })
        await settle(page)
        const result = await page
          .locator('.chart-v5')
          .evaluate(async (chart) => {
            const root = chart.parentElement!
            const legend = chart.querySelector('.chart-legend')!
            const getHeights = () =>
              [
                legend,
                chart.querySelector(
                  '.chart-container > svg > rect:not([data-layer])',
                )!,
              ].map((element) => element.getBoundingClientRect().height)
            const frame = () =>
              new Promise((done) => requestAnimationFrame(done))
            const sizes = []
            for (let width = 200; width <= 500; width += 4) {
              root.style.width = `${width}px`
              let known = ''
              let same = 0
              while (same < 4) {
                await frame()
                const next = JSON.stringify(getHeights())
                same = next === known ? same + 1 : 0
                known = next
              }
              const shown = legend.querySelectorAll('[role="toolbar"] button')
              sizes.push({
                width,
                heights: getHeights(),
                names: [...shown].map(
                  (button) =>
                    button.querySelector('[data-legend-name]')?.textContent ??
                    '',
                ),
                values: legend.querySelectorAll(
                  '[role="toolbar"] [data-legend-value]',
                ).length,
              })
            }
            return sizes
          })
        await component.unmount()
        return result
      }
      const getLegends = (sizes: Awaited<ReturnType<typeof measure>>) =>
        sizes.map(({ width, heights: [height], names }) => ({
          width,
          height,
          names,
        }))
      const without = await measure('2027-02-01T00:00:00Z')
      expect(without.every((size) => size.values === 0)).toBe(true)
      const withValues = await measure(NOW)
      expect(getLegends(withValues)).toEqual(getLegends(without))
      // The word above the line of now takes the same at each width
      const differences = withValues.map(
        ({ heights }, index) => heights[1] - without[index].heights[1],
      )
      expect(new Set(differences).size).toBe(1)
      expect(withValues.some((size) => size.values > 0)).toBe(true)
    })
  }
}

test('has no label for an older run', async ({ mount, page }) => {
  const forecastLegend = 'Model: [1] 31 Dec\nModel: [2] 30 Dec'
  const falling = (hour: number) => 6 - hour / 60
  const run = (index: number, value: TestSeries['value']): TestSeries => ({
    ...FORECAST,
    name: `Forecast [${index}]`,
    value,
  })
  let items = await display(page, [run(1, falling), run(2, wave())])
  const component = await mount(story, { ...phone, items, forecastLegend })
  await expect(legend(page)).toBeVisible()
  await settle(page)
  await expect(label(page)).toHaveCount(0)
  await component.unmount()

  items = await display(page, [run(1, wave(4)), run(2, shifted(-26))])
  await mount(story, { ...phone, items, forecastLegend })
  await expect(label(page)).toHaveText('4.00 · 1 Jan, 22:00')
})

test('has a label in a flood, above all levels', async ({ mount, page }) => {
  const thresholds = ['Warning', 'Alarm level'].map((name, index) => ({
    value: 0.2 + index / 5,
    label: name,
    color: '#c62828',
  }))
  const items = await display(page, [{ ...FORECAST, thresholds }])
  await mount(story, { ...phone, items })
  await expect(label(page)).toHaveText(PEAK_TEXT)
})

/** At 60% of the period */
const EARLY_TEXT = '5.30 · 1 Jan, 00:00'
const EARLY: TestSeries = {
  ...FORECAST,
  value: shifted(-22),
  forecastDate: 60,
}
const resetZoom = (page: Page) => page.locator('.chart-reset-zoom')

/** Three times as large, around a part of the width */
async function zoomAt(page: Page, middle: number) {
  const fingers = await useFingers(page)
  await fingers.drag(
    [await place(page, middle - 0.03), await place(page, middle + 0.03)],
    [await place(page, middle - 0.09), await place(page, middle + 0.09)],
  )
  await expect(resetZoom(page)).toBeVisible()
}

/** The number of requests until now */
function countRequests(page: Page) {
  let count = 0
  page.on('request', (request) => {
    if (request.url().includes('/story-fews/')) count++
  })
  return () => count
}

for (const loadsZoom of [false, true]) {
  test(`is the highest of the whole period, also zoomed in${loadsZoom ? ' with other values' : ''}`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize(WIDE_VIEWPORT)
    const items = await display(page, [EARLY, MEASURED])
    const getCount = countRequests(page)
    // The request after a zoom waits for a clock that goes on
    if (loadsZoom) await page.clock.install({ time: NOW })
    await mount(story, { ...wide, items, loadsZoom })
    await expect(label(page)).toHaveText(EARLY_TEXT)
    const zoom = async (middle: number) => {
      const count = getCount()
      await zoomAt(page, middle)
      if (loadsZoom) await expect.poll(getCount).toBeGreaterThan(count)
      await page.waitForTimeout(500)
      await settle(page)
    }
    // It is out of view: the last value in view still rises, but is no highest
    await zoom(0.3)
    await expect(label(page)).toHaveCount(0)
    await resetZoom(page).tap()
    await expect(label(page)).toHaveText(EARLY_TEXT)
    // It is in view, beside the button to reset the zoom
    await zoom(0.8)
    await expect(label(page)).toHaveText(EARLY_TEXT)
  })
}

test.describe('new values while zoomed in', () => {
  /** Zoomed in, with the values of that part */
  async function setUp(
    page: Page,
    mount: (
      story: string,
      props: object,
    ) => Promise<{
      update: (props: object) => Promise<void>
    }>,
    forecast: TestSeries,
    middle: number,
  ) {
    await page.setViewportSize(WIDE_VIEWPORT)
    const items = await display(page, [forecast])
    const getCount = countRequests(page)
    await page.clock.install({ time: NOW })
    const props = { ...wide, items, loadsZoom: true }
    const component = await mount(story, props)
    await expect(label(page)).toHaveText(EARLY_TEXT)
    await zoomAt(page, middle)
    await expect.poll(getCount).toBe(2)
    await page.waitForTimeout(500)
    await settle(page)

    const refresh = async (newer: TestSeries) => {
      await answerWith(page, [newer])
      const count = getCount()
      await component.update({ ...props, refreshedAt: NOW })
      await expect.poll(getCount).toBeGreaterThan(count)
      await page.waitForTimeout(500)
      await settle(page)
    }
    return { refresh, getCount }
  }

  for (const answer of ['none', 'error'] as const) {
    test(`the old peak has no label when its part is asked again: ${answer}`, async ({
      mount,
      page,
    }) => {
      const { refresh, getCount } = await setUp(page, mount, EARLY, 0.3)
      const newer = { ...EARLY, value: wave(2), forecastDate: 61 }
      await refresh(newer)
      await answerWith(page, [{ ...newer, answer }])
      const count = getCount()
      const box = (await plot(page).boundingBox())!
      const y = box.y + box.height + 12
      const fingers = await useFingers(page)
      await fingers.drag(
        [{ x: box.x + 0.95 * box.width, y }],
        [{ x: box.x + 0.05 * box.width, y }],
      )
      await expect.poll(getCount).toBeGreaterThan(count)
      await page.waitForTimeout(500)
      await expect(label(page)).toHaveCount(0)
    })
  }

  test('a higher value out of view takes the label away', async ({
    mount,
    page,
  }) => {
    const { refresh } = await setUp(page, mount, EARLY, 0.8)
    await expect(label(page)).toHaveText(EARLY_TEXT)
    const value = (hour: number) => (hour === 115 ? 9 : EARLY.value(hour))
    await refresh({ ...EARLY, value, forecastDate: 61 })
    await expect(label(page)).toHaveCount(0)
  })

  test('the same forecast again keeps its label', async ({ mount, page }) => {
    const { refresh } = await setUp(page, mount, EARLY, 0.8)
    await refresh(EARLY)
    await expect(label(page)).toHaveText(EARLY_TEXT)
  })

  test('without a forecast date any new values take it away', async ({
    mount,
    page,
  }) => {
    const undated = { ...EARLY, forecastDate: undefined }
    await setUp(page, mount, undated, 0.8)
    await expect(label(page)).toHaveCount(0)
    await resetZoom(page).tap()
    await expect(label(page)).toHaveText(EARLY_TEXT)
  })
})

test('has none while a longer period loads, or when that fails', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(WIDE_VIEWPORT)
  const items = await display(page, [EARLY])
  const component = await mount(story, { ...wide, items })
  await expect(label(page)).toHaveText(EARLY_TEXT)
  for (const [day, answer] of [
    [4, 'none'],
    [5, 'error'],
    [6, undefined],
  ] as const) {
    await answerWith(page, [{ ...EARLY, to: 200, answer }])
    const period = [PERIOD[0], `2027-01-0${day}T00:00:00Z`]
    const asked = page.waitForRequest('**/story-fews/**')
    await component.update({ ...wide, items, period })
    await asked
    await page.waitForTimeout(300)
    if (answer) await expect(label(page)).toHaveCount(0)
    else await expect(label(page)).toHaveText(EARLY_TEXT)
  }
})

test('no label moves along with a gesture, also not in the other charts', async ({
  mount,
  page,
}) => {
  const items = await display(page, [FORECAST, MEASURED])
  await mount(story, { ...phone, items, charts: 2, height: '600px' })
  await expect(label(page)).toHaveCount(2)
  await settle(page)
  const box = (await plot(page).first().boundingBox())!
  const from = { x: box.x + box.width / 2, y: box.y + box.height + 12 }
  const to = { ...from, x: from.x - 20 }
  // In the page, as the labels are back soon after the last move
  await page.evaluate((selector) => {
    const count = () => document.querySelectorAll(selector).length
    const counts = [count()]
    Object.assign(window, { labelCounts: counts })
    new MutationObserver(() => counts.push(count())).observe(document.body, {
      childList: true,
      subtree: true,
    })
  }, '[data-highest-label]')
  const fingers = await useFingers(page)
  await fingers.down(from)
  await fingers.moveTo([from], [to])
  await expect
    .poll(() =>
      page.evaluate(() =>
        Math.min(
          ...(window as unknown as { labelCounts: number[] }).labelCounts,
        ),
      ),
    )
    .toBe(0)
  await page.waitForTimeout(200)
  await fingers.up()
})

for (const charts of [1, 2]) {
  test(`a dashboard on a phone has them in a panel of ${charts}, with plots as high`, async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { charts: { charts } })
    let isAnswered = false
    await page.route('**/test-fews/**/systemtime*', (route) =>
      isAnswered
        ? route.fulfill({ body: '2026-12-25T10:01:00Z' })
        : route.fulfill({ status: 503 }),
    )
    await mount('dashboard/DashboardDisplay/Panels', {
      width: 390,
      height: 780,
      // No map: its time slider would choose a time
      density: 'touch',
    })
    await expect(page.locator('[data-column]').first()).toBeVisible()
    const all = page.locator('.chart-v5')
    await expect(all).toHaveCount(charts)
    const getPlaces = () =>
      plot(page).evaluateAll((plots) =>
        plots.map((area) => {
          const { y, height } = area.getBoundingClientRect()
          return { y, height }
        }),
      )
    // Without the time of FEWS there is no now
    await expect(values(page)).toHaveCount(0)
    await settle(page)
    const before = await getPlaces()

    isAnswered = true
    await page.clock.fastForward(61_000)
    await expect(values(page)).toHaveText(
      charts === 1 ? [/3\.00/] : [/3\.00/, /4\.68/],
    )
    await settle(page)
    expect(await getPlaces()).toEqual(before)
  })
}

test('a value reads the same everywhere', async ({ mount, page }) => {
  await page.setViewportSize(WIDE_VIEWPORT)
  const items = await display(page, [
    { ...FORECAST, value: wave(4321.5, 1180.5) },
    { ...MEASURED, to: 62, value: () => 1235 },
  ])
  await mount(story, { ...wide, items, locale: 'de' })
  await expect(entry(page, 'Forecast')).toContainText('jetzt')
  const getTexts = async () => {
    const texts = await values(page).allInnerTexts()
    return texts.map((text) => /[\d.,]*\d/.exec(text)?.[0])
  }
  const now = await getTexts()
  expect(now[0]).toMatch(/^11\d\d(\.\d+)?$/)
  expect(now[1]).toMatch(/^1235(\.0+)?$/)
  await expect(label(page)).toHaveText(/^4322 · /)
  for (const text of await values(page).allInnerTexts())
    expect(text).not.toMatch(/\d,\d/)

  const fingers = await useFingers(page)
  // At the last measured value, which is that of now
  await fingers.tap(await place(page, 62 / HOURS))
  await expect(line(page)).toBeVisible()
  expect(await getTexts()).toEqual(now)
  await page.locator('[data-legend-more]').tap()
  const row = list(page).locator('[data-legend-item]')
  await expect(row.filter({ hasText: 'Measured' })).toContainText('1235')
  await expect(row.filter({ hasText: 'Forecast' })).toContainText(/11\d\d\.\d/)
  for (const text of await row.allInnerTexts())
    expect(text).not.toMatch(/\d,\d/)
})

test('a value ahead is not that of now', async ({ mount, page }) => {
  await page.setViewportSize(WIDE_VIEWPORT)
  // At 12:00 and at 15:00, 40 minutes from now
  const items = await display(page, [
    { ...FORECAST, from: 0, step: 3, value: (hour) => hour },
  ])
  await mount(story, { ...wide, items })
  await expect(values(page)).toHaveText(/^60(\.0+)?( m3\/s)? · 12:00$/, {
    useInnerText: true,
  })
})

test('a legend on the plot has them in its list only', async ({
  mount,
  page,
}) => {
  const items = await display(page, [FORECAST, MEASURED])
  const placement = 'upper left'
  await mount(story, { ...phone, height: '420px', items, placement })
  await expect(legend(page)).toContainText('Forecast')
  await settle(page)
  await expect(values(page)).toHaveCount(0)
  await page.locator('[data-legend-more]').tap()
  await expect(list(page)).toContainText('0.82')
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
  await expect(label(page)).toHaveCount(0)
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
        ['6-german', [FORECAST, MEASURED], { locale: 'de' }],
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
