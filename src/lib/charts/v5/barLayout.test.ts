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
    chart = getChart(items),
    resources = getResources(items),
  }: {
    hidden?: number[]
    chart?: ReturnType<typeof getChart>
    resources?: Record<string, Series>
  } = {},
) {
  const layout = getBarLayout(getBarGroups(chart.series), {
    resources,
    isHidden: (item) => hidden.includes(chart.series.indexOf(item)),
  })
  return chart.series.map((item) => layout.get(item)!)
}

/** From where to where the bar that ends at an hour is drawn, in hours */
function getBar({ rows, from, to }: PlacedBars, hour: number) {
  const row = rows.x.indexOf(hour * HOUR)
  return [from[row], to[row]].map((time) => time / HOUR)
}

const HALF = [
  [1.025, 1.525],
  [1.475, 1.975],
]

/** Somewhat narrower, with room for the outlines */
const HALF_WITH_OUTLINES = [
  [1.075, 1.475],
  [1.525, 1.925],
]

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
      for (const { rows, ...places } of bars) {
        expect(rows.start[0]).toBe((first - step) * HOUR)
        expect(getBar({ rows, ...places }, first)).toEqual([
          first - step,
          first,
        ])
      }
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
    const [rain, , , snow] = getLayout(
      [
        { name: 'Rain [1]', run: 'a', values: every(1, 0, 3) },
        { name: 'Snow [1]', run: 'a', values: every(1, 0, 3) },
        { name: 'Rain [2]', run: 'b', values: every(1, 0, 3) },
        { name: 'Snow [2]', run: 'b', values: every(1, 0, 3) },
      ],
      { hidden: [1, 2] },
    )
    expect([getBar(rain, 2), getBar(snow, 2)]).toEqual(HALF_WITH_OUTLINES)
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

  it('has a series at the same place in each run', () => {
    const [rain, snow, nextRain, nextSnow] = getLayout([
      { name: 'Rain [1]', run: 'a', values: every(1, 0, 3) },
      { name: 'Snow [1]', run: 'a', values: every(1, 0, 3) },
      { name: 'Rain [2]', run: 'b', values: every(1, 0, 3) },
      { name: 'Snow [2]', run: 'b', values: every(1, 0, 3) },
    ])
    expect([getBar(rain, 2), getBar(snow, 2)]).toEqual(HALF_WITH_OUTLINES)
    expect([getBar(nextRain, 2), getBar(nextSnow, 2)]).toEqual(
      HALF_WITH_OUTLINES,
    )
  })

  it.each([
    ['Rain', 'Snow'],
    ['Rain', 'Rain'],
  ])('has the previous run at the bars of its series: %s, %s', (...names) => {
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
    const bars = getLayout(items, {
      chart: withPrevious,
      resources: { ...resources, previous: resources.s1 },
    })
    expect(bars.map((item) => getBar(item, 2))).toEqual([
      ...HALF_WITH_OUTLINES,
      HALF_WITH_OUTLINES[1],
    ])
  })

  it('has runs without a series in common over each other', () => {
    const layout = getLayout([
      { name: 'Measured', values: every(1, 0, 3) },
      { name: 'Rain [1]', run: 'a', values: every(1, 0, 3) },
      { name: 'Rain [2]', run: 'b', values: every(1, 0, 3) },
    ])
    expect(layout.map((bars) => getBar(bars, 2))).toEqual([
      [1, 2],
      [1, 2],
      [1, 2],
    ])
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

it('has a place for each of many series, also with outlines', () => {
  const layout = getLayout(
    ['a', 'b'].flatMap((run) =>
      Array.from({ length: 15 }, (_, index) => ({
        name: `Rain ${index} [${run === 'a' ? 1 : 2}]`,
        run,
        values: every(1, 0, 3),
      })),
    ),
  )
  const starts = layout.slice(0, 15).map((bars) => getBar(bars, 2))
  for (const [index, [from, to]] of starts.entries()) {
    expect(to).toBeGreaterThan(from)
    expect(from).toBeGreaterThanOrEqual(starts[index - 1]?.[1] ?? 1)
  }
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
  const get = (hours: number, hidden = '', data = resources) => [
    ...getCachedBarLayout(owner, 'y0', groups, {
      resources: data,
      isHidden: ({ id }) => id === hidden,
      view: [0, hours * HOUR],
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
