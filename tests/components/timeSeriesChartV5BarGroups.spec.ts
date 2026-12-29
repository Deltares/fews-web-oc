import { expect, test } from '@playwright/test'
import {
  bars,
  display,
  entries,
  getBarImages,
  getBars,
  getSettledPlot,
  getLightBars,
  hourly,
  quarters,
  rows,
  shoot,
  story,
  type RainSeries,
} from './barCharts'

const period = ['2026-12-22T00:00:00Z', '2026-12-23T00:00:00Z']
const days = ['2026-12-21T00:00:00Z', '2026-12-25T00:00:00Z']
const FIRST_HOUR = 48
const HOURS = 24

const measured = { name: 'Rain measured', color: '#1565c0' }
const forecast = { name: 'Rain forecast', color: '#e65100' }
const radar = { name: 'Rain radar', color: '#2e7d32' }

const rain = (from: number, to: number, scale: number, shift = 0) =>
  Object.fromEntries(
    Array.from({ length: to - from + 1 }, (_, index) => {
      const hour = from + index
      const value = scale * (1.2 + Math.sin((hour + shift) / 2.5))
      return [hour, Number(value.toFixed(2))]
    }),
  )

const scenes: Record<string, RainSeries[]> = {
  overlap: [
    { ...measured, values: rain(40, 62, 0.7) },
    { ...forecast, values: rain(57, 80, 0.8, 1) },
  ],
  three: [
    { ...measured, values: rain(40, 80, 0.7) },
    { ...forecast, values: rain(40, 80, 0.8, 1) },
    { ...radar, values: rain(40, 80, 0.6, 2) },
  ],
  steps: [
    { ...measured, values: rain(0, 168, 0.7) },
    {
      name: 'Rain per day',
      color: '#90a4ae',
      values: { 0: 9, 24: 14, 48: 19.5, 72: 17, 96: 21, 120: 16, 144: 12 },
    },
  ],
  runs: [
    { ...measured, name: 'Rain [1]', run: 'a', values: rain(40, 80, 0.7) },
    { ...radar, name: 'Snow [1]', run: 'a', values: rain(40, 80, 0.4, 4) },
    { ...forecast, name: 'Rain [2]', run: 'b', values: rain(40, 80, 0.8, 1) },
    {
      name: 'Snow [2]',
      run: 'b',
      color: '#8e24aa',
      values: rain(40, 80, 0.5, 5),
    },
  ],
}

for (const theme of ['light', 'dark']) {
  test(`images of bars next to each other, ${theme}`, async ({
    mount,
    page,
  }) => {
    for (const [name, series] of Object.entries(scenes)) {
      await page.unroute('**/story-fews/**')
      const items = await display(page, series)
      const component = await mount(story, {
        items,
        theme,
        period: name === 'steps' ? days : period,
      })
      await expect(entries(page)).toHaveCount(series.length)
      await expect(bars(page).first()).toBeAttached()
      await getSettledPlot(page)
      expect((await getLightBars(page)).length > 0).toBe(name === 'runs')
      await shoot(page, `${name}-${theme}`)
      await component.unmount()
    }
  })

  test(`image of many narrow bars, ${theme}`, async ({ mount, page }) => {
    const items = await display(page, [
      { ...measured, values: quarters(0, 3) },
      { ...forecast, values: quarters(2, 2.4) },
    ])
    await mount(story, { items, theme })
    await expect(bars(page).first()).toBeAttached()
    await getSettledPlot(page)
    // There is no room to have them next to each other
    expect(await getBarImages(page)).toEqual([true])
    await shoot(page, `dense-${theme}`)
  })
}

test('the first bar of a forecast with a longer step has a value', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { ...measured, values: rain(24, 60, 0.7) },
    { ...forecast, values: { 63: 2.5, 66: 3, 69: 2, 72: 1 } },
  ])
  await mount(story, {
    items,
    period,
    height: '240px',
    selected: '2026-12-22T13:00:00Z',
  })
  await expect(entries(page).nth(1)).toHaveAccessibleName(/forecast 2\.50/)
  const plot = await getSettledPlot(page)
  const widths = (await getBars(page)).map(({ width }) => width / plot.width)
  expect(widths.filter((width) => width > 0.1)).toHaveLength(4)
  await page.mouse.move(plot.x + (plot.width * 13) / HOURS, plot.y + 40)
  await expect(rows(page).filter({ hasText: 'forecast' })).toContainText(
    '2.5 mm · 22 Dec, 15:00',
  )
  await shoot(page, 'longer-step')
})

test('the legend has the order of the display, and not of drawing', async ({
  mount,
  page,
}) => {
  const items = await display(page, scenes.steps)
  await mount(story, { items, period: days })
  await expect(entries(page)).toHaveCount(2)
  await expect(entries(page).nth(0)).toContainText('measured')
  await expect(entries(page).nth(1)).toContainText('per day')
  await getSettledPlot(page)
  // The long ones are behind the others
  const [first] = await getBars(page)
  expect(first.width).toBeGreaterThan(100)
})

test('images of an empty series and of a gap', async ({ mount, page }) => {
  const gap = rain(40, 80, 0.5, 2)
  for (let hour = 53; hour < 68; hour++) delete gap[hour]
  for (const [name, series, shown] of [
    ['empty', [...scenes.steps, { ...forecast, values: {} }], days],
    [
      'gap',
      [
        { ...measured, values: rain(40, 80, 0.7) },
        { ...forecast, values: gap },
      ],
      period,
    ],
  ] as [string, RainSeries[], string[]][]) {
    await page.unroute('**/story-fews/**')
    const items = await display(page, series)
    const component = await mount(story, { items, period: shown })
    await expect(entries(page)).toHaveCount(series.length)
    await expect(bars(page).first()).toBeAttached()
    const plot = await getSettledPlot(page)
    const widest = Math.max(...(await getBars(page)).map(({ width }) => width))
    // A day of four, or an hour of 24
    expect(widest / plot.width).toBeCloseTo(name === 'gap' ? 0.0375 : 0.245, 2)
    await shoot(page, name)
    await component.unmount()
  }
})

test('bars have half of the width only where both have a value', async ({
  mount,
  page,
}) => {
  const items = await display(page, scenes.overlap)
  await mount(story, { items, period })
  await expect.poll(async () => (await getBars(page)).length).toBeGreaterThan(9)
  const plot = await getSettledPlot(page)
  const hour = plot.width / HOURS
  const widths = (await getBars(page)).map(({ width }) => width / hour)
  const full = widths.filter((width) => Math.abs(width - 0.9) < 0.01)
  const half = widths.filter((width) => Math.abs(width - 0.45) < 0.01)
  // Until 56 and from 63 there is one value, and two between them
  expect(half).toHaveLength(12)
  expect(full).toHaveLength(widths.length - 12)
})

test('the tooltip has both values over the whole interval', async ({
  mount,
  page,
}) => {
  const items = await display(page, scenes.overlap)
  await mount(story, { items, period })
  await expect(entries(page)).toHaveCount(2)
  await expect.poll(async () => (await getBars(page)).length).toBeGreaterThan(9)
  const plot = await getSettledPlot(page)
  const { 60: first } = scenes.overlap[0].values
  const { 60: second } = scenes.overlap[1].values
  for (const part of [0.04, 0.25, 0.5, 0.75, 0.96]) {
    const hour = 59 + part - FIRST_HOUR
    await page.mouse.move(
      plot.x + (plot.width * hour) / HOURS,
      plot.y + 40 + part,
    )
    await expect(rows(page)).toHaveCount(2)
    await expect(rows(page).nth(0)).toContainText(`${first} mm`)
    await expect(rows(page).nth(1)).toContainText(`${second} mm`)
    // The end of the interval, and not that of the part that is drawn
    await expect(rows(page).nth(0)).toContainText('12:00')
    await expect(rows(page).nth(1)).toContainText('12:00')
  }
  await shoot(page, 'tooltip')
})

test('a hidden series leaves no empty place', async ({ mount, page }) => {
  const items = await display(page, scenes.three)
  await mount(story, { items, period })
  await expect(entries(page)).toHaveCount(3)
  await expect.poll(async () => (await getBars(page)).length).toBeGreaterThan(9)
  const plot = await getSettledPlot(page)
  const getWidth = async () =>
    ((await getBars(page))[5].width * HOURS) / plot.width
  expect(await getWidth()).toBeCloseTo(0.3, 2)
  await entries(page).nth(1).click()
  await expect.poll(getWidth).toBeCloseTo(0.45, 2)
  await entries(page).nth(1).click()
  await expect.poll(getWidth).toBeCloseTo(0.3, 2)
})

test('the bars of one series in two runs are over each other', async ({
  mount,
  page,
}) => {
  const items = await display(page, scenes.runs)
  await mount(story, { items, period })
  await expect.poll(async () => (await getBars(page)).length).toBeGreaterThan(9)
  await getSettledPlot(page)
  const half = <T>(all: T[]) => [
    all.slice(0, all.length / 2),
    all.slice(all.length / 2),
  ]
  const [rain, snow] = half(await getBars(page))
  const [nextRain, nextSnow] = half(await getLightBars(page))
  for (let hour = 3; hour < 9; hour++) {
    for (const [first, next] of [
      [rain, nextRain],
      [snow, nextSnow],
    ]) {
      expect(next[hour].x).toBeGreaterThan(first[hour].x)
      expect(next[hour].x + next[hour].width).toBeLessThan(
        first[hour].x + first[hour].width,
      )
    }
    // The other series is beside those
    const end = rain[hour].x + rain[hour].width
    expect(snow[hour].x).toBeGreaterThanOrEqual(end)
  }
})

test('a hidden series stays hidden, and the others do not', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    { ...measured, values: quarters(0, 3) },
    { ...forecast, values: quarters(2, 2.4) },
    { ...radar, values: hourly({ 60: 1 }) },
  ])
  await mount(story, { items })
  const getImages = () => getBarImages(page)
  await expect.poll(getImages).toEqual([true])
  await entries(page).filter({ hasText: 'measured' }).click()
  await expect(entries(page).filter({ hasText: 'measured' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(entries(page).filter({ hasText: 'forecast' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect.poll(getImages).toEqual([true])
  await entries(page).filter({ hasText: 'measured' }).click()
  await expect.poll(getImages).toEqual([true])
})
