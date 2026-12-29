import type { TimeSeriesDisplaySubplot } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import {
  getBarLayout,
  getBarParts,
  getCachedBarLayout,
  type PlacedBars,
} from './barLayout'
import { getBarGroups } from './barRows'
import { addPreviousRun } from './previousRunSeries'

const HOUR = 3_600_000

type Values = [hour: number, value: number | null][]
interface Item {
  name: string
  run?: string
  values: Values
}

const every = (step: number, first: number, last: number, value = 1): Values =>
  Array.from({ length: (last - first) / step + 1 }, (_, index) => [
    first + index * step,
    value,
  ])

const getChart = (items: Item[]) =>
  timeSeriesDisplayToChartConfig({
    items: items.map(({ name, run }, index) => ({
      request: `s${index}`,
      taskRunId: run,
      legend: name,
      type: 'line',
      lineStyle: 'bar',
      visibleInPlot: true,
      yAxis: { axisPosition: 'left' },
    })),
  } as TimeSeriesDisplaySubplot)

const getResources = (items: Item[]) =>
  Object.fromEntries(
    items.map(({ values }, index) => [
      `s${index}`,
      {
        data: values.map(([hour, y]) => ({
          x: new Date(hour * HOUR),
          y,
          flag: '0',
        })),
      } as Series,
    ]),
  )

function getLayout(
  items: Item[],
  {
    hidden = [],
    plotWidth,
    chart = getChart(items),
    resources = getResources(items),
  }: {
    hidden?: number[]
    plotWidth?: number
    chart?: ReturnType<typeof getChart>
    resources?: Record<string, Series>
  } = {},
) {
  const layout = getBarLayout(getBarGroups(chart.series), {
    resources,
    plotWidth,
    isHidden: (item) => hidden.includes(chart.series.indexOf(item)),
  })
  return chart.series.map((item) => layout.get(item)!)
}

/** From where to where the bar that ends at an hour is drawn, in hours */
function getBar({ rows, from, to }: PlacedBars, hour: number) {
  const row = rows.x.indexOf(hour * HOUR)
  return [from[row], to[row]].map((time) => time / HOUR)
}

/** The bars that end at an hour are in this order, and none is over another */
function expectBeside(bars: PlacedBars[], hour: number) {
  const places = bars.map((item) => getBar(item, hour))
  for (const [index, [from, to]] of places.entries()) {
    expect(to).toBeGreaterThan(from)
    expect(from).toBeGreaterThanOrEqual(places[index - 1]?.[1] ?? hour - 1)
  }
  expect(places.at(-1)![1]).toBeLessThanOrEqual(hour)
}

/** Each bar that ends at an hour is within the one before it */
function expectNested(bars: PlacedBars[], hour: number) {
  const places = bars.map((item) => getBar(item, hour))
  for (const [index, [from, to]] of places.slice(1).entries()) {
    expect(from).toBeGreaterThan(places[index][0])
    expect(to).toBeLessThan(places[index][1])
    // Never much narrower, however many there are
    expect(to - from).toBeGreaterThan((places[0][1] - places[0][0]) / 4)
  }
}

const HALF = [
  [1.025, 1.525],
  [1.475, 1.975],
]

/** Of each run the rain and the snow */
const runs = ['a', 'b'].flatMap((run, index) =>
  ['Rain', 'Snow'].map((name) => ({
    name: `${name} [${index + 1}]`,
    run,
    values: every(1, 0, 3),
  })),
)

describe('getBarLayout', () => {
  it('has the full width for one series', () => {
    const [bars] = getLayout([{ name: 'Rain', values: every(1, 0, 3) }])
    expect([0, 1, 2, 3].map((hour) => getBar(bars, hour))).toEqual([
      [0, 0],
      [0, 1],
      [1, 2],
      [2, 3],
    ])
  })

  it('has bars next to each other only where more series have a value', () => {
    const [measured, forecast] = getLayout([
      {
        name: 'Measured',
        values: [
          [0, 1],
          [1, 1],
          [2, 1],
          [3, null],
        ],
      },
      { name: 'Forecast', values: every(1, 2, 5) },
    ])
    expect(getBar(measured, 1)).toEqual([0, 1])
    // It starts where the measurement before it ends
    expect([getBar(measured, 2), getBar(forecast, 2)]).toEqual(HALF)
    expect(getBar(forecast, 3)).toEqual([2, 3])
    expect(getBar(forecast, 5)).toEqual([4, 5])
  })

  it('gives the room of a hidden series to the others', () => {
    const items = ['a', 'b', 'c'].map((name) => ({
      name,
      values: every(1, 0, 3),
    }))
    const widths = getLayout(items).map((bars) => {
      const [from, to] = getBar(bars, 2)
      return to - from
    })
    for (const width of widths) expect(width).toBeCloseTo(1 / 3)
    const [first, , last] = getLayout(items, { hidden: [1] })
    expect([getBar(first, 2), getBar(last, 2)]).toEqual(HALF)
  })

  it('keeps the interval of each series with another step', () => {
    const [hourly, daily] = getLayout([
      { name: 'Hourly', values: every(1, 0, 48) },
      { name: 'Daily', values: every(24, 0, 48) },
    ])
    expect(getBar(hourly, 24)).toEqual([23, 24])
    expect(getBar(daily, 24)).toEqual([0, 24])
    expect(daily.step).toBeGreaterThan(hourly.step)
    expect([hourly.padding, daily.padding]).toEqual([0.1, 0.02])
  })

  it.each<[string, Values]>([
    ['no values', []],
    ['one value', [[30, 3]]],
    ['only a missing value', [[30, null]]],
    ['only missing values', every(1, 0, 48).map(([hour]) => [hour, null])],
  ])('does not join different steps by a series with %s', (_, values) => {
    const items = [
      { name: 'Hourly', values: every(1, 0, 48) },
      { name: 'Other', values },
      { name: 'Daily', values: every(24, 0, 48) },
    ]
    const [hourly, , daily] = getLayout(items)
    expect(getBar(hourly, 24)).toEqual([23, 24])
    expect(getBar(daily, 24)).toEqual([0, 24])
  })

  it('has one value next to the others', () => {
    const [hourly, one] = getLayout([
      { name: 'Hourly', values: every(1, 0, 5) },
      { name: 'One', values: [[2, 3]] },
    ])
    expect([getBar(hourly, 2), getBar(one, 2)]).toEqual(HALF)
    expect(getBar(hourly, 3)).toEqual([2, 3])
  })

  describe.each([
    ['one run', ['Forecast']],
    ['two runs', ['Forecast [1]', 'Forecast [2]']],
  ])('the first bar of %s', (_, names) => {
    it.each<[string, Values, number, number]>([
      ['15 minutes, then hourly', every(0.25, -5, 0), 1, 1],
      ['hourly, then 3-hourly', every(1, -5, 0), 3, 3],
      ['hourly from before, and daily', every(1, -30, 72), 24, 24],
      ['hourly to after its start', every(1, -5, 1), 3, 3],
    ])('has its own step: %s', (_, values, first, step) => {
      const [, ...bars] = getLayout([
        { name: 'Measured', values },
        ...names.map((name, index) => ({
          name,
          run: `run ${index}`,
          values: every(step, first, first + 3 * step),
        })),
      ])
      for (const { rows } of bars)
        expect(rows.start[0]).toBe((first - step) * HOUR)
      const places = bars.map((item) => getBar(item, first))
      if (bars.length === 1) expect(places).toEqual([[first - step, first]])
      else expectNested(bars, first)
    })
  })

  it('has the short first step of a forecast with steps that grow', () => {
    const [, forecast] = getLayout([
      { name: 'Measured', values: every(1, -5, 0) },
      {
        name: 'Forecast',
        values: [...every(1, 1, 3), ...every(3, 6, 24)],
      },
    ])
    expect([1, 2, 6].map((hour) => getBar(forecast, hour))).toEqual([
      [0, 1],
      [1, 2],
      [3, 6],
    ])
  })

  it('has no width for the first bar when no other one is before it', () => {
    const [, daily] = getLayout([
      { name: 'Hourly', values: every(1, -5, 48) },
      { name: 'Daily', values: every(24, 0, 48) },
    ])
    expect(getBar(daily, 0)).toEqual([0, 0])
    expect(getBar(daily, 24)).toEqual([0, 24])
  })

  it('has one step for one value between the times of others', () => {
    const [, one] = getLayout([
      { name: 'Hourly', values: every(1, 0, 20) },
      { name: 'One', values: [[10.5, 3]] },
    ])
    expect(one.rows.start).toEqual([9.5 * HOUR])
    // In front of the others, and narrower than those
    expect(getBar(one, 10.5)).toEqual([9.75, 10.25])
  })

  it('has different series next to each other when each run has one hidden', () => {
    const bars = getLayout(runs, { hidden: [1, 2] })
    expectBeside([bars[0], bars[3]], 2)
  })

  it('has the full width beside a hidden series with other times', () => {
    const items = [
      { name: 'First', values: every(1, 0, 6) },
      { name: 'Second', values: every(1, 0.5, 6.5) },
    ]
    const [, second] = getLayout(items, { hidden: [0] })
    expect(getBar(second, 2.5)).toEqual([1.5, 2.5])
  })

  it('has narrower bars in front of bars that end at other times', () => {
    const [first, second] = getLayout([
      { name: 'First', values: every(1, 0, 6) },
      { name: 'Second', values: every(1, 0.5, 6.5) },
    ])
    expect(getBar(first, 2)).toEqual([1, 2])
    expect(getBar(second, 2.5)).toEqual([1.75, 2.25])
  })

  it('does not draw a bar after a gap over the bars of others', () => {
    const [, second] = getLayout([
      { name: 'First', values: every(1, 0, 4) },
      { name: 'Second', values: every(1, 0, 4).filter(([hour]) => hour !== 1) },
    ])
    expect(getBar(second, 1)).toEqual([0, 1])
    expect(getBar(second, 2)).toEqual(HALF[1])
    expect(second.rows.y[1]).toBeNaN()
  })

  it.each([
    ['wide', 1000],
    ['narrow', 30],
  ])('has the runs of a series over each other, %s', (_, plotWidth) => {
    const [rain, snow, nextRain, nextSnow] = getLayout(runs, { plotWidth })
    expectBeside([rain, snow], 2)
    expectBeside([nextRain, nextSnow], 2)
    if (plotWidth === 1000) {
      expectNested([rain, nextRain], 2)
      expectNested([snow, nextSnow], 2)
    } else {
      expect(getBar(nextRain, 2)).toEqual(getBar(rain, 2))
      expect(getBar(nextSnow, 2)).toEqual(getBar(snow, 2))
    }
    expect(rain.isOverlaid || snow.isOverlaid).toBe(false)
  })

  it('has six runs within each other, also when some are hidden', () => {
    const items = Array.from({ length: 6 }, (_, index) => ({
      name: `Rain [${index + 1}]`,
      run: `${index}`,
      values: every(1, 0, 3),
    }))
    const bars = getLayout(items)
    expectNested(bars, 2)
    const [last] = getLayout(items, { hidden: [0, 1, 2, 3, 4] }).slice(-1)
    expect(getBar(last, 2)).toEqual(getBar(bars[5], 2))
  })

  it('has all bars over each other when the series are too narrow', () => {
    const bars = getLayout(runs, { plotWidth: 9 })
    expect(bars.map((item) => getBar(item, 2))).toEqual(Array(4).fill([1, 2]))
    expect(bars.map(({ isOverlaid }) => isOverlaid)).toEqual([
      false,
      true,
      true,
      true,
    ])
  })

  it('counts the hidden bars too, so a click never changes the look', () => {
    const get = (hidden: number[]) =>
      getLayout(runs, { plotWidth: 9, hidden }).map(
        ({ isOverlaid }) => isOverlaid,
      )
    expect(get([0, 2, 3])).toEqual(get([]))
  })

  it('is not over a series that it follows', () => {
    const hindcast = { values: every(1, 0, 10) }
    const forecast = { values: every(1, 10, 20) }
    const bars = getLayout(
      [
        { name: 'Hindcast north', ...hindcast },
        { name: 'Forecast north', ...forecast },
        { name: 'Hindcast south', ...hindcast },
        { name: 'Forecast south', ...forecast },
      ],
      { plotWidth: 20 },
    )
    expect(bars.map(({ isOverlaid }) => isOverlaid)).toEqual([
      false,
      false,
      true,
      true,
    ])
  })

  it.each([
    ['Rain', 'Snow'],
    ['Rain', 'Rain'],
  ])('has the previous run over its series: %s, %s', (...names) => {
    const items = names.map((name) => ({
      name,
      run: 'a',
      values: every(1, 0, 3),
    }))
    const chart = getChart(items)
    const withPrevious = addPreviousRun(chart, {
      item: chart.series[1],
      key: 'previous',
      taskRunId: 'b',
      currentName: 'Snow · T0 2 Jan',
      previousName: 'Snow · T0 1 Jan',
    })
    const resources = getResources(items)
    const [first, second, previous] = getLayout(items, {
      chart: withPrevious,
      resources: { ...resources, previous: resources.s1 },
    })
    expectBeside([first, second], 2)
    expectNested([second, previous], 2)
  })

  it('has the measurements before the runs, which are over each other', () => {
    const [measured, ...bars] = getLayout([
      { name: 'Measured', values: every(1, 0, 3) },
      { name: 'Rain [1]', run: 'a', values: every(1, 0, 3) },
      { name: 'Rain [2]', run: 'b', values: every(1, 0, 3) },
    ])
    expectBeside([measured, bars[0]], 2)
    expectNested(bars, 2)
  })

  it('shows the bars of two series with equal values, also of a short one', () => {
    const dry = [
      { name: 'Rain A [1]', run: 'a', values: every(1, 1, 3, 0) },
      { name: 'Rain B [1]', run: 'a', values: every(1, 1, 5, 0) },
    ]
    expect(getLayout(dry).map((bars) => getBar(bars, 2))).toEqual(HALF)
  })

  it('has a hindcast and a forecast of one series at one place', () => {
    const header = (run: string, parameter: string) => ({
      taskRunId: run,
      locationId: 'l',
      parameterId: parameter,
    })
    const items = [
      { name: 'Snow [1]', run: 'a', values: every(1, 0, 10) },
      { name: 'Hindcast [1]', run: 'a', values: every(1, 0, 5) },
      { name: 'Forecast [1]', run: 'a', values: every(1, 5, 10) },
      { name: 'Snow [2]', run: 'b', values: every(1, 0, 10) },
      { name: 'Forecast [2]', run: 'b', values: every(1, 0, 10) },
    ]
    const resources = getResources(items)
    for (const [index, { name, run }] of items.entries()) {
      resources[`s${index}`].header = header(
        run,
        name.startsWith('Snow') ? 'snow' : 'rain',
      ) as Series['header']
    }
    const [snow, hindcast, forecast, , next] = getLayout(items, { resources })
    expectBeside([snow, hindcast], 3)
    expectBeside([snow, forecast], 8)
    expectNested([hindcast, next], 3)
    expectNested([forecast, next], 8)
    // Both have the same value there: that is one bar
    const getWidth = (bars: PlacedBars, hour: number) => {
      const [from, to] = getBar(bars, hour)
      return to - from
    }
    expect(getWidth(forecast, 5)).toBeCloseTo(getWidth(forecast, 8))
    expect(getWidth(next, 5)).toBeCloseTo(getWidth(next, 8))
  })

  describe('a hindcast and a forecast of one run at one time', () => {
    /** The hindcast ends where the forecast starts, at hour 5 */
    const getOwn = (
      hindcast: number,
      forecast: number,
      options: { hidden?: number[]; plotWidth?: number } = {},
    ) =>
      getLayout(
        [
          {
            name: 'Forecast [1]',
            run: 'a',
            values: every(1, 5, 10, forecast),
          },
          {
            name: 'Hindcast [1]',
            run: 'a',
            values: every(1, 0, 5, hindcast),
          },
        ],
        options,
      ).map((bars) => getBar(bars, 5))

    it('has only the forecast when the values are equal', () => {
      const [forecast, hindcast] = getOwn(2, 2)
      expect(forecast).toEqual([4, 5])
      expect(hindcast[1] - hindcast[0]).toBe(0)
      const [, alone] = getOwn(2, 2, { hidden: [0] })
      expect(alone).toEqual([4, 5])
    })

    it('has other values next to each other, as a solid bar hides a value', () => {
      for (const [hindcast, forecast] of [
        [3, 2],
        [2, 3],
      ])
        expect(getOwn(hindcast, forecast)).toEqual([
          [4.025, 4.525],
          [4.475, 4.975],
        ])
    })

    it('has the value of both in the tooltip', () => {
      const bars = getLayout([
        { name: 'Hindcast [1]', run: 'a', values: every(1, 0, 5, 2) },
        { name: 'Forecast [1]', run: 'a', values: every(1, 5, 10, 2) },
      ])
      for (const { rows, from, to } of bars) {
        const row = rows.x.indexOf(5 * HOUR)
        expect(rows.y[row]).toBe(2)
        const parts = getBarParts({ ...bars[0], rows, from, to })
        const own = parts.filter((part) => part.row === row)
        expect(own.at(0)?.start).toBe(4 * HOUR)
        expect(own.at(-1)?.end).toBe(5 * HOUR)
      }
    })
  })

  it('has many bars over each other, unless they are hardly ever together', () => {
    const getOverlaid = (first: number) =>
      getLayout([
        { name: 'Measured', values: every(0.25, 0, 100) },
        { name: 'Forecast', values: every(0.25, first, 160) },
      ]).map(({ isOverlaid }) => isOverlaid)
    expect(getOverlaid(0)).toEqual([false, true])
    expect(getOverlaid(98)).toEqual([false, false])
  })
})

it('has a place for each of many series', () => {
  const layout = getLayout(
    ['a', 'b'].flatMap((run) =>
      Array.from({ length: 15 }, (_, index) => ({
        name: `Rain ${index} [${run === 'a' ? 1 : 2}]`,
        run,
        values: every(1, 0, 3),
      })),
    ),
  )
  expectBeside(layout.slice(0, 15), 2)
  expectNested([layout[0], layout[15]], 2)
})

describe('getCachedBarLayout', () => {
  const items = [
    { name: 'a', values: every(1, 0, 400) },
    { name: 'b', values: every(1, 0, 400) },
  ]
  const { series } = getChart(items)
  const groups = getBarGroups(series)
  const resources = getResources(items)
  const owner = {}
  const get = (
    hours: number,
    hidden = '',
    data = resources,
    plotWidth = 1000,
  ) => [
    ...getCachedBarLayout(owner, 'y0', groups, {
      resources: data,
      isHidden: ({ id }) => id === hidden,
      view: [0, hours * HOUR],
      plotWidth,
    }).values(),
  ]

  it('has the same bars until they are drawn otherwise', () => {
    const near = get(100)
    expect(get(50)[0]).toBe(near[0])
    expect(near.map(({ isOverlaid }) => isOverlaid)).toEqual([false, false])
    const far = get(400)
    expect(far.map(({ isOverlaid }) => isOverlaid)).toEqual([false, true])
    expect(get(390)[1]).toBe(far[1])
    expect(getBar(get(100)[0], 2)).toEqual(HALF[0])
  })

  it('goes by the width of a bar, not by the number of bars', () => {
    const isOverlaid = (plotWidth: number) =>
      get(400, '', resources, plotWidth)[1].isOverlaid
    expect(isOverlaid(1000)).toBe(true)
    expect(isOverlaid(2000)).toBe(false)
  })

  it('has a thinner line around narrow bars', () => {
    const getLine = (plotWidth: number) =>
      get(400, '', resources, plotWidth)[1].lineWidth
    // Of 5, 2.5 and 1 pixels, the last ones over each other
    expect([4000, 2000, 400].map(getLine)).toEqual([1, 0.5, 0.1])
  })

  it('does not go back and forth around the least width', () => {
    // 2 bars of 2 pixels are 250 hours
    const isOverlaid = (hours: number) => get(hours)[1].isOverlaid
    expect(isOverlaid(100)).toBe(false)
    expect([245, 255, 245].map(isOverlaid)).toEqual([false, false, false])
    expect(isOverlaid(300)).toBe(true)
    expect([255, 245, 255].map(isOverlaid)).toEqual([true, true, true])
    expect(isOverlaid(200)).toBe(false)
  })

  it('has other bars for other values and hidden series', () => {
    expect(getBar(get(50)[0], 2)).toEqual(HALF[0])
    expect(getBar(get(50, 's1')[0], 2)).toEqual([1, 2])
    const next = { ...resources, s1: { data: [] } as unknown as Series }
    expect(getBar(get(50, '', next)[0], 2)).toEqual([1, 2])
    expect(getBar(get(50)[0], 2)).toEqual(HALF[0])
  })
})

describe('getBarParts', () => {
  it('has no room between the parts, and does not divide a zero', () => {
    const [bars] = getLayout([
      {
        name: 'a',
        values: [
          [0, 1],
          [1, 0],
          [2, 2],
          [3, null],
        ],
      },
      { name: 'b', values: every(1, 0, 3) },
    ])
    const parts = getBarParts(bars)
    expect(parts.map(({ row, isBar }) => [row, isBar])).toEqual([
      [0, true],
      [1, true],
      [2, false],
      [2, true],
      [2, false],
      [3, true],
    ])
    for (const [index, { start }] of parts.slice(1).entries()) {
      expect(start).toBe(parts[index].end)
    }
  })
})
