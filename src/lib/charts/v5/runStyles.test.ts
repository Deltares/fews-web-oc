import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { getRunPattern } from './runPattern'
import { addRunStyles, type KnownPairs } from './runStyles'

const LEGEND = 'River: [1] a\nRiver: [2] b\nRiver: [3] c'

/** Of a location, from one hour to another */
function toSeries(place: string, from: number, to: number, module = 'river') {
  const series = new Series(new SeriesUrlRequest('test', '/series'))
  series.header = {
    identity: JSON.stringify(['instantaneous', module, place, 'Q', []]),
  }
  series.data = [from, to].map((hour) => ({
    x: new Date(hour),
    y: 1,
    flag: '0',
  }))
  return series
}
const line = (
  name: string,
  key: string,
  options: Partial<ChartSeries> = {},
): ChartSeries => ({
  id: key,
  dataResources: [key],
  name,
  type: 'line',
  options: { x: { key: 'x', axisIndex: 0 }, y: { key: 'y', axisIndex: 0 } },
  unit: '',
  style: { stroke: 'red' },
  ownStyle: { style: { stroke: 'blue' } },
  visibleInLegend: true,
  visibleInPlot: true,
  visibleInTable: true,
  thresholds: [],
  ...options,
})
const run = (index: number, options: Partial<DisplayRun> = {}): DisplayRun => ({
  key: `run-${index}`,
  taskRunId: `run-${index}`,
  index,
  name: 'River',
  t0: new Date(Date.UTC(2026, 11, 28 - index)),
  ...options,
})
function style(
  series: ChartSeries[],
  {
    runs = [run(1), run(2), run(3)],
    forecastLegend = LEGEND,
    resources = {} as Record<string, Series>,
    knownPairs = new Map() as KnownPairs,
  } = {},
) {
  const chart = { id: 'chart', title: '', series }
  const charts = [chart]
  const styled = addRunStyles({
    charts,
    runs,
    forecastLegend,
    resources,
    knownPairs,
    getRunLabel: ({ t0, isWhatIf }) =>
      `${isWhatIf ? 'What-if ' : ''}${t0.getUTCDate()} Dec`,
  })
  return { charts, styled, series: styled[0].series }
}

describe('getRunPattern', () => {
  it('differs for the first four runs and is one thin line after those', () => {
    const dashes = [1, 2, 3, 4, 5].map((number) => getRunPattern(number).dash)
    expect(new Set(dashes).size).toBe(5)
    expect(dashes[0]).toBeUndefined()
    expect(getRunPattern(6)).toEqual(getRunPattern(5))
  })
})

/** The colors in a chart: red is that of the run, blue that of the series */
const getStrokes = ({ series }: { series: ChartSeries[] }) => [
  ...new Set(series.map((item) => item.style.stroke)),
]

/** With a value for each hour */
function toHourly(place: string, from: number, to: number, module?: string) {
  const series = toSeries(place, from, to, module)
  series.data = Array.from({ length: to - from + 1 }, (_, index) => ({
    x: new Date(from + index),
    y: 1,
    flag: '0',
  }))
  return series
}

/** The hindcast and forecast of two runs; the forecasts start at hour 24 */
const parts = [1, 2].flatMap((index) => [
  line(`Hindcast [${index}]`, `h${index}`),
  line(`Forecast [${index}]`, `f${index}`),
])
/** The values from one hour to another, with `shared` hours in both */
function getParts([from, to]: [number, number], shared = 0) {
  const hindcast = () =>
    toHourly('north', from, Math.min(to, 24 + shared), 'hindcast')
  const forecast = () => toHourly('north', Math.max(from, 24), to)
  return { h1: hindcast(), f1: forecast(), h2: hindcast(), f2: forecast() }
}

describe('the colors while series load', () => {
  const orders = [
    ['h1', 'f1', 'h2', 'f2'],
    ['f1', 'h1', 'f2', 'h2'],
    ['h2', 'h1', 'f2', 'f1'],
    ['f2', 'f1', 'h2', 'h1'],
  ]

  it.each(orders)('are always those of the runs, with %s first', (...order) => {
    const all: Record<string, Series> = getParts([0, 72])
    const knownPairs: KnownPairs = new Map()
    const resources: Record<string, Series> = {}
    for (const key of ['', ...order]) {
      if (key) resources[key] = all[key]
      const styled = style(parts, { resources, knownPairs })
      expect(getStrokes(styled)).toEqual(['red'])
    }
  })

  it.each(orders)(
    'change once to those of the series with several lines, with %s first',
    (...order) => {
      const knownPairs: KnownPairs = new Map()
      const resources: Record<string, Series> = {}
      const strokes = order.map((key) => {
        const place = key.startsWith('h') ? 'north' : 'south'
        resources[key] = toHourly(place, 0, 72)
        return getStrokes(style(parts, { resources, knownPairs })).join()
      })
      expect(strokes.at(-1)).toBe('blue')
      expect(strokes.join(' ')).toMatch(/^red( red)*( blue)+$/)
    },
  )

  it('are those of the runs when a series fails or has no values', () => {
    const { h1, h2, f2 } = getParts([0, 72])
    expect(getStrokes(style(parts, { resources: { h1, h2, f2 } }))).toEqual([
      'red',
    ])
    const empty = toSeries('north', 0, 0)
    empty.data = undefined
    const resources = { h1, f1: empty, h2, f2 }
    expect(getStrokes(style(parts, { resources }))).toEqual(['red'])
  })

  it('are those of the series for two models of one place', () => {
    const knownPairs: KnownPairs = new Map()
    const getModels = (from: number, to: number) =>
      Object.fromEntries(
        parts.map(({ id }) => [id, toHourly('north', from, to, id[0])]),
      )
    const resources = getModels(0, 72)
    expect(getStrokes(style(parts, { resources, knownPairs }))).toEqual([
      'blue',
    ])
    // Also after a zoom to a time in which one has a value or none
    const { h1, h2 } = getModels(70, 72)
    for (const f1 of [toHourly('north', 71, 72, 'f'), undefined]) {
      const zoomed = { h1, h2, ...(f1 ? { f1 } : {}) }
      expect(
        getStrokes(style(parts, { resources: zoomed, knownPairs })),
      ).toEqual(['blue'])
    }
  })

  it('are those of the runs in a short period around T0', () => {
    // The hindcast has two values in the time of the forecast
    for (const period of [
      [20, 30],
      [23, 28],
      [24, 40],
    ] satisfies [number, number][]) {
      const resources = getParts(period, 2)
      expect(getStrokes(style(parts, { resources }))).toEqual(['red'])
    }
  })

  const every = (step: number, from: number, to: number) =>
    Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step)

  it.each([
    ['6 hours beside 1 hour', every(6, 0, 12), every(1, 0, 72)],
    ['a day beside 1 hour', every(24, -120, 48), every(1, 0, 240)],
    ['high and low water', every(6, 3, 15), every(1 / 6, 0, 24)],
    ['two far apart', [0, 72], every(1, 0, 96)],
    ['only at the end', every(1, 70, 72), every(1, 0, 72)],
  ])('are those of the series for a few values: %s', (_, few, many) => {
    const resources = Object.fromEntries(
      parts.map(({ id }) => {
        const series = toSeries('north', 0, 0, id[0])
        const hours = id.startsWith('h') ? few : many
        series.data = hours.map((hour) => ({
          x: new Date(hour * 3_600_000),
          y: 1,
          flag: '0',
        }))
        return [id, series]
      }),
    )
    for (const type of ['line', 'bar'] as const) {
      const items = parts.map((item) => ({ ...item, type }))
      expect(getStrokes(style(items, { resources }))).toEqual(['blue'])
    }
  })

  it('go by the longest period, whichever comes first', () => {
    // In the short one the hindcast is as long as the forecast
    const short = getParts([24, 30], 6)
    const long = getParts([-72, 96], 6)
    const knownPairs: KnownPairs = new Map()
    const getColors = (resources: Record<string, Series>) =>
      getStrokes(style(parts, { resources, knownPairs }))
    expect(getColors(short)).toEqual(['blue'])
    expect(getColors(long)).toEqual(['red'])
    expect(getColors(short)).toEqual(['red'])
  })

  it('forget what was of other series with the same requests', () => {
    const knownPairs: KnownPairs = new Map()
    const several = Object.fromEntries(
      parts.map(({ id }) => [id, toHourly(id[0], 0, 72)]),
    )
    expect(
      getStrokes(style(parts, { resources: several, knownPairs })),
    ).toEqual(['blue'])
    const { h1, h2, f1, f2 } = getParts([0, 72])
    const steps: Record<string, Series>[] = [
      { h1, h2 },
      { h1, h2, f1, f2 },
    ]
    for (const resources of steps)
      expect(getStrokes(style(parts, { resources, knownPairs }))).toEqual([
        'red',
      ])
  })

  it('do not need what is known of series that are gone', () => {
    const knownPairs: KnownPairs = new Map()
    const resources = getParts([0, 72])
    style(parts, { resources, knownPairs })
    expect(knownPairs.size).toBe(2)
    const others = parts.map((item) => ({ ...item, taskRunId: 'other' }))
    style([...parts.slice(0, 2), ...others.slice(2)], { resources, knownPairs })
    expect(knownPairs.size).toBe(2)
    style([parts[0], parts[2]], { resources, knownPairs })
    expect(knownPairs.size).toBe(0)
  })

  it('stay those of the series when another run is picked', () => {
    const knownPairs: KnownPairs = new Map()
    const resources = Object.fromEntries(
      parts.map(({ id }) => [id, toHourly(id[0], 0, 72)]),
    )
    style(parts, { resources, knownPairs })
    const picked = [...parts, line('Hindcast [3]', 'h3')]
    expect(getStrokes(style(picked, { resources, knownPairs }))).toEqual([
      'blue',
    ])
  })
})

describe('addRunStyles', () => {
  it('gives the same charts with one run', () => {
    const { charts, styled } = style([
      line('Q [1]', 'a'),
      line('Observed', 'b'),
    ])
    expect(styled).toBe(charts)
  })

  it('gives values of a newer run the T0 of that run, not that of the display', () => {
    const forecastDate = new Date(Date.UTC(2026, 11, 30))
    const newer = toSeries('north', 0, 10)
    newer.header.forecastDate = forecastDate
    const key = `1:${forecastDate.getTime()}`
    const added = { key, taskRunId: undefined, t0: forecastDate }
    const { series } = style(
      [
        line('Q [1]', 'a', { taskRunId: 'run-1' }),
        line('H [1]', 'b', { taskRunId: 'run-1' }),
        line('Q [2]', 'c', { taskRunId: 'run-2' }),
      ],
      {
        // Two runs with one number have none
        runs: [
          run(1, { ...added, index: undefined }),
          run(1, { index: undefined }),
          run(2),
        ],
        resources: { a: newer },
      },
    )
    expect(series.map(({ runLabel }) => runLabel)).toEqual([
      '30 Dec',
      '27 Dec',
      '26 Dec',
    ])
  })

  it('gives each run a pattern, a number and its T0, and no other name', () => {
    const { series } = style([
      line('Q [1]', 'a'),
      line('Q [2]', 'b'),
      line('Observed', 'c'),
    ])
    expect(series[0]).toMatchObject({
      name: 'Q [1]',
      runLabel: '27 Dec',
      runLine: { text: '[1]' },
      style: { stroke: 'red', 'stroke-width': '2' },
    })
    expect(series[1]).toMatchObject({
      name: 'Q [2]',
      runLabel: '26 Dec',
      runLine: { text: '[2]' },
      style: { stroke: 'red', 'stroke-dasharray': '9 4' },
    })
    expect(series[2]).toEqual(line('Observed', 'c'))
  })

  it('leaves a dash of FEWS alone', () => {
    const dashed = { style: { 'stroke-dasharray': '5 5', 'stroke-width': '3' } }
    const { series } = style([line('Q [1]', 'a'), line('Q [2]', 'b', dashed)])
    expect(series[1].style).toEqual(dashed.style)
    expect(series[1].runLine?.text).toBe('[2]')
  })

  it('has the colors of the series when a run has several lines', () => {
    const items = ['North', 'South'].flatMap((place) =>
      [1, 2].map((index) => line(`${place} [${index}]`, `${place}${index}`)),
    )
    const resources = Object.fromEntries(
      items.map(({ id }) => [id, toSeries(id.slice(0, -1), 0, 9)]),
    )
    const knownPairs: KnownPairs = new Map()
    const { series } = style(items, { resources, knownPairs })
    expect(series.map((item) => item.style.stroke)).toEqual(
      Array(4).fill('blue'),
    )
    expect(new Set(series.map(({ runLine }) => runLine?.line)).size).toBe(4)
    // Also after a zoom to a time without the values of one
    const { North1, North2 } = resources
    const zoomed = style(items, { resources: { North1, North2 }, knownPairs })
    expect(getStrokes(zoomed)).toEqual(['blue'])
  })

  it.each(['line', 'bar'] as const)(
    'counts a hindcast and its forecast as one %s',
    (type) => {
      const items = [1, 2].flatMap((index) => [
        line(`Hindcast [${index}]`, `h${index}`, { type }),
        line(`Forecast [${index}]`, `f${index}`, { type }),
      ])
      const resources = {
        h1: toSeries('north', 0, 10, 'river-hindcast'),
        f1: toSeries('north', 10, 20),
        h2: toSeries('north', 0, 8, 'river-hindcast'),
        f2: toSeries('north', 8, 18),
      }
      const { series } = style(items, { resources })
      expect(series.map((item) => item.style.stroke)).toEqual(
        Array(4).fill('red'),
      )
      expect(series[0].runLine).toEqual(series[1].runLine)
      expect(series[0].runLine).not.toEqual(series[2].runLine)
      if (type === 'bar') expect(series[2].style).toEqual({ stroke: 'red' })
    },
  )

  it('leaves measurements as FEWS gives them, also with a task run', () => {
    const measured = line('Observed', 'm', { taskRunId: 'import' })
    const imported = run(9, { taskRunId: 'import', index: undefined })
    const runs = [run(1), run(2), imported]
    const { series } = style(
      [
        measured,
        line('Q [1]', 'a', { taskRunId: 'run-1' }),
        line('Q [2]', 'b', { taskRunId: 'run-2' }),
      ],
      { runs },
    )
    expect(series[0]).toEqual(measured)
    expect(series[2].style['stroke-dasharray']).toBe('9 4')

    // Nor with one run without a number beside them
    const { charts, styled } = style(
      [measured, line('Q', 'a', { taskRunId: 'run-1' })],
      { runs, forecastLegend: '' },
    )
    expect(styled).toBe(charts)
  })

  it('says in words that a run is a what-if', () => {
    const runs = [run(1), run(2, { isWhatIf: true })]
    const { series } = style([line('Q [1]', 'a'), line('Q [2]', 'b')], { runs })
    expect(series[1].runLabel).toBe('What-if 26 Dec')
  })

  it('never gives two runs one entry in the legend', () => {
    const t0 = new Date(Date.UTC(2026, 11, 28))
    const unnumbered = { forecastLegend: '' }
    const items = ['run-1', 'run-2'].map((taskRunId) =>
      line('Q', taskRunId, { taskRunId }),
    )
    const getLabels = (...names: string[]) => {
      const runs = names.map((name, index) =>
        run(index + 1, { index: undefined, name, t0 }),
      )
      const { series } = style(items, { ...unnumbered, runs })
      return series.map(({ runLabel }) => runLabel)
    }
    expect(getLabels('River', 'Coast')).toEqual([
      'River 28 Dec',
      'Coast 28 Dec',
    ])
    expect(new Set(getLabels('River', 'River')).size).toBe(2)
    // Nothing is known of the runs
    expect(getLabels()).toEqual([undefined, '(2)'])
  })

  it('has no number at a line when FEWS did not number the runs', () => {
    const items = ['run-1', 'run-2'].map((taskRunId) =>
      line('Q', taskRunId, { taskRunId }),
    )
    const runs = [1, 2].map((index) => run(index, { index: undefined }))
    const { series } = style(items, { forecastLegend: '', runs })
    expect(series[1].runLine).toBeUndefined()
    expect(series[1].style['stroke-dasharray']).toBe('9 4')
  })
})

describe('a forecast with the history of its hindcast', () => {
  const HOUR = 3_600_000
  const START = Date.UTC(2026, 11, 19, 16)
  const LAST = 313
  /** The hour of T0 of each run, after the start */
  const T0S = [235, 223, 211]
  const getT0 = (index: number) => new Date(START + T0S[index - 1] * HOUR)
  const runs = [1, 2, 3].map((index) => run(index, { t0: getT0(index) }))
  const names = ['Forecast', 'Hindcast']
  // As FEWS numbers its colors, over all series
  const items = names.flatMap((name, part) =>
    [1, 2, 3].map((index) =>
      line(`Q [${index}] ${name}`, `${name[0]}${index}`, {
        ownStyle: { style: { stroke: `color ${part * 3 + index}` } },
      }),
    ),
  )
  const wave = (hour: number) => 300 + 40 * Math.sin(hour / 9)

  interface Shape {
    from?: number
    to?: number
    step?: number
    value?: (hour: number) => number
    t0?: Date
  }
  function toRun(
    module: string,
    { from = 0, to = LAST, step = 1, value = wave, t0 }: Shape,
  ) {
    const series = toSeries('north', 0, 0, module)
    series.header.forecastDate = t0
    const length = Math.max(0, Math.floor((to - from) / step) + 1)
    series.data = Array.from({ length }, (_, index) => {
      const hour = from + index * step
      return { x: new Date(START + hour * HOUR), y: value(hour), flag: '0' }
    })
    return series
  }
  /** Each run with a forecast of the whole period, and a hindcast up to T0 */
  function getAll(
    {
      from = 0,
      to = LAST,
      hasT0 = true,
    }: { from?: number; to?: number; hasT0?: boolean } = {},
    hindcast: Shape = {},
    forecast: Shape = {},
  ): Record<string, Series> {
    return Object.fromEntries(
      [1, 2, 3].flatMap((index) => {
        const last = Math.min(to, T0S[index - 1])
        const t0 = hasT0 ? getT0(index) : undefined
        return [
          [`F${index}`, toRun('forecast', { from, to, t0, ...forecast })],
          [`H${index}`, toRun('hindcast', { from, to: last, t0, ...hindcast })],
        ]
      }),
    )
  }
  const getColors = (
    resources: Record<string, Series>,
    knownPairs: KnownPairs = new Map(),
    knownRuns = runs,
  ) => getStrokes(style(items, { resources, knownPairs, runs: knownRuns }))
  const OF_RUNS = ['red']
  const OF_SERIES = ['color 1', 'color 4']

  it('has the values that it has in FEWS', () => {
    const { F1, H1, H2 } = getAll()
    const lengths = [F1, H1, H2].map(({ data }) => data?.length)
    expect(lengths).toEqual([314, 236, 224])
  })

  it.each([
    ['forecasts', ['F1', 'F2', 'F3', 'H1', 'H2', 'H3']],
    ['hindcasts', ['H1', 'H2', 'H3', 'F1', 'F2', 'F3']],
    ['last run', ['H3', 'F3', 'F2', 'H2', 'H1', 'F1']],
  ])('is one line with it, with the %s loaded first', (_, order) => {
    const all = getAll()
    const knownPairs: KnownPairs = new Map()
    const resources: Record<string, Series> = {}
    for (const key of order) {
      resources[key] = all[key]
      expect(getColors(resources, knownPairs)).toEqual(OF_RUNS)
    }
    const { series } = style(items, { resources, knownPairs, runs })
    const lines = series.map(({ runLine }) => runLine?.line)
    expect(lines.slice(0, 3)).toEqual(lines.slice(3))
    expect(new Set(lines).size).toBe(3)
  })

  it('is one line whatever says T0, or when a value is rounded', () => {
    const withoutT0 = getAll({ hasT0: false })
    expect(getColors(withoutT0)).toEqual(OF_RUNS)
    expect(getColors(getAll(), new Map(), [])).toEqual(OF_RUNS)
    const rounded = { value: (hour: number) => Math.fround(wave(hour)) }
    expect(getColors(getAll({}, rounded))).toEqual(OF_RUNS)
    // Nothing says where a hindcast would stop
    expect(getColors(withoutT0, new Map(), [])).toEqual(OF_SERIES)
  })

  it.each([
    ['ends just before T0', -2, OF_RUNS],
    ['ends just after T0', 2, OF_RUNS],
    ['ends long before T0', -20, OF_SERIES],
    ['ends long after T0', 20, OF_SERIES],
  ])('has a hindcast that %s', (_, hours, colors) => {
    const resources = getAll()
    for (const index of [1, 2, 3])
      resources[`H${index}`] = toRun('hindcast', {
        to: T0S[index - 1] + hours,
        t0: getT0(index),
      })
    expect(getColors(resources)).toEqual(colors)
  })

  it('is one line in a short period around T0', () => {
    const one = items.filter(({ id }) => !id.endsWith('3'))
    for (const [from, to] of [
      [215, 240],
      [220, 237],
      [222, 236],
    ]) {
      const resources = getAll({ from, to })
      expect(getStrokes(style(one, { resources, runs }))).toEqual(OF_RUNS)
    }
  })

  it('stays one line in a zoom, also to a time before T0', () => {
    const knownPairs: KnownPairs = new Map()
    getColors(getAll(), knownPairs)
    for (const [from, to] of [
      [50, 120],
      [-200, 100],
      [230, 240],
      [280, 300],
    ])
      expect(getColors(getAll({ from, to }), knownPairs)).toEqual(OF_RUNS)
    // While the hindcasts still have the values of the last period
    const { H1, H2, H3 } = getAll()
    const { F1, F2, F3 } = getAll({ from: 50, to: 120 })
    const mixed = { F1, F2, F3, H1, H2, H3 }
    expect(getColors(mixed, knownPairs)).toEqual(OF_RUNS)
  })

  it('is one line once a period says so, also a shorter one', () => {
    const knownPairs: KnownPairs = new Map()
    // Before T0 these can be two models as well
    for (const to of [200, 100, 0])
      expect(getColors(getAll({ from: 0, to }), knownPairs)).toEqual(OF_SERIES)
    const later = getAll({ from: 190, to: 300 })
    expect(getColors(later, knownPairs)).toEqual(OF_RUNS)
  })

  it('is one line with thinned values, of which only some have one time', () => {
    const knownPairs: KnownPairs = new Map()
    const thinned = getAll({}, { step: 3 }, { step: 2 })
    expect(getColors(thinned, knownPairs)).toEqual(OF_RUNS)
    // Without a time that both have, what is known stays
    const apart = getAll({}, { step: 2 }, { step: 2, from: -1 })
    expect(getColors(apart, knownPairs)).toEqual(OF_RUNS)
    expect(getColors(apart)).toEqual(OF_SERIES)
  })

  it('is one line in a zoom that says so after one with few shared times', () => {
    const knownPairs: KnownPairs = new Map()
    const thinned = getAll({}, { step: 11 }, { step: 7 })
    expect(getColors(thinned, knownPairs)).toEqual(OF_SERIES)
    const zoomed = getAll({ from: 190, to: 300 })
    expect(getColors(zoomed, knownPairs)).toEqual(OF_RUNS)
  })

  it('is one line where its hindcast has no values, unless they are two', () => {
    const past = getAll({ from: 0, to: 200 })
    const future = getAll({ from: 240, to: 300 })
    const knownPairs: KnownPairs = new Map()
    expect(getColors(past, knownPairs)).toEqual(OF_SERIES)
    expect(getColors(future, knownPairs)).toEqual(OF_RUNS)
    const others: KnownPairs = new Map()
    getColors(getAll({}, { value: (hour) => wave(hour) + 1 }), others)
    expect(getColors(future, others)).toEqual(OF_SERIES)
  })

  it('stays one line when a newer run comes in a zoom before T0', () => {
    const knownPairs: KnownPairs = new Map()
    getColors(getAll(), knownPairs)
    const newer = { t0: new Date(START + 247 * HOUR) }
    const zoomed = getAll({ from: 50, to: 120 }, newer, newer)
    expect(getColors(zoomed, knownPairs)).toEqual(OF_RUNS)
    // Until the values of that run say something else
    const other = { ...newer, value: (hour: number) => wave(hour) + 1 }
    const changed = getAll({ from: 50, to: 120 }, other, newer)
    expect(getColors(changed, knownPairs)).toEqual(OF_SERIES)
  })

  it('is another line with other values, also after a move to another time', () => {
    const knownPairs: KnownPairs = new Map()
    const value = (hour: number) => wave(hour) + 1
    const getPeriod = (from: number, to: number) =>
      getAll({}, { from, to, value }, { from, to })
    const before = getPeriod(0, 90)
    const after = getPeriod(100, 190)
    expect(getColors(before, knownPairs)).toEqual(OF_SERIES)
    // The forecasts are of the new period first
    const { F1, F2, F3 } = after
    getColors({ ...before, F1, F2, F3 }, knownPairs)
    expect(getColors(after, knownPairs)).toEqual(OF_SERIES)
    // Also when only a few values are left
    expect(getColors(getPeriod(150, 151), knownPairs)).toEqual(OF_SERIES)
  })

  it('is another line than a hindcast with other values', () => {
    const calculatedAgain = (hour: number) =>
      wave(hour) + (hour === 100 ? 0.01 : 0)
    expect(getColors(getAll({}, { value: calculatedAgain }))).toEqual(OF_SERIES)
    // Also when that comes later, as with a new calculation
    const knownPairs: KnownPairs = new Map()
    expect(getColors(getAll(), knownPairs)).toEqual(OF_RUNS)
    const again = getAll({}, { value: calculatedAgain })
    expect(getColors(again, knownPairs)).toEqual(OF_SERIES)
  })

  it.each([
    ['dry', () => 0],
    ['equal', wave],
  ])('is not what two %s models are', (_, value) => {
    // Both go on after T0, one of them longer
    for (const to of [LAST, LAST - 24]) {
      const knownPairs: KnownPairs = new Map()
      const resources = getAll({}, { value, to }, { value })
      expect(getColors(resources, knownPairs)).toEqual(OF_SERIES)
      for (const from of [100, 300, 313]) {
        const zoomed = getAll({ from }, { value, to }, { value })
        expect(getColors(zoomed, knownPairs)).toEqual(OF_SERIES)
      }
    }
  })

  it('is one line of a river that is dry', () => {
    const value = () => 0
    expect(getColors(getAll({}, { value }, { value }))).toEqual(OF_RUNS)
  })

  it('is no reason to have the bars of both as one', () => {
    const bars = items.map((item) => ({ ...item, type: 'bar' as const }))
    const styled = style(bars, { resources: getAll(), runs })
    expect(getStrokes(styled)).toEqual(OF_SERIES)
  })
})

describe('the colors of runs with several lines', () => {
  const colored = (
    name: string,
    id: string,
    color: string,
    options: Partial<ChartSeries> = {},
  ) =>
    line(name, id, {
      ownStyle: { style: { stroke: color, fill: 'none' } },
      ...options,
    })
  const getAll = (items: ChartSeries[], places: Record<string, string>) => ({
    resources: Object.fromEntries(
      items.map(({ id }) => [id, toSeries(places[id[0]], 0, 9)]),
    ),
  })
  const places = { F: 'north', H: 'south', X: 'east' }
  const getOwn = (series: ChartSeries[]) =>
    series.map(({ style }) => style.stroke)

  // The colors of FEWS for 3 runs, with purple for two different series
  const items = [
    colored('Q [1] Forecast', 'F1', 'blue'),
    colored('Q [2] Forecast', 'F2', 'purple'),
    colored('Q [3] Forecast', 'F3', 'red'),
    colored('Q [1] Hindcast', 'H1', 'cyan'),
    colored('Q [2] Hindcast', 'H2', 'green'),
    colored('Q [3] Hindcast', 'H3', 'purple'),
  ]

  it('are those of the same series in the first run', () => {
    const { series } = style(items, getAll(items, places))
    const colors = ['blue', 'blue', 'blue', 'cyan', 'cyan', 'cyan']
    expect(getOwn(series)).toEqual(colors)
    // The runs still differ
    const dashes = series.map(({ style }) => style['stroke-dasharray'])
    expect(new Set(dashes).size).toBe(3)
  })

  it('go by the number of a run and not by the order of the series', () => {
    const reversed = items.toReversed()
    const { series } = style(reversed, getAll(items, places))
    const colors = ['cyan', 'cyan', 'cyan', 'blue', 'blue', 'blue']
    expect(getOwn(series)).toEqual(colors)
    const withoutFirst = items.filter(({ id }) => !id.endsWith('1'))
    const others = style(withoutFirst, getAll(items, places))
    expect(getOwn(others.series)).toEqual([
      'purple',
      'purple',
      'green',
      'green',
    ])
  })

  it('are its own for a series that the first run does not have', () => {
    const added = [...items, colored('Level [2]', 'X2', 'orange')]
    const { series } = style(added, getAll(added, places))
    expect(getOwn(series).at(-1)).toBe('orange')
    // Nor when only the name is the same
    const { resources } = getAll(items, places)
    resources.H2 = toSeries('west', 0, 9)
    expect(getOwn(style(items, { resources }).series)[4]).toBe('green')
  })

  it('are those of the first run that has the series', () => {
    const added = [
      ...items,
      colored('Level [3]', 'X3', 'brown'),
      colored('Level [2]', 'X2', 'orange'),
    ]
    const { series } = style(added, getAll(added, places))
    expect(getOwn(series).slice(-2)).toEqual(['orange', 'orange'])
  })

  it('go by the order of series with one name', () => {
    const same = items.map((item) => ({
      ...item,
      name: item.name.replace(/ \w+$/, ''),
    }))
    const { series } = style(same, getAll(same, places))
    const colors = ['blue', 'blue', 'blue', 'cyan', 'cyan', 'cyan']
    expect(getOwn(series)).toEqual(colors)
  })

  it('are also those of bars and markers, and nothing else of their look', () => {
    const toLook = (fill: string, width: string) => ({
      style: { fill },
      markerStyle: { fill, stroke: fill, 'stroke-width': width },
    })
    const mixed = items.map((item, index) => ({
      ...item,
      type: item.id.startsWith('F') ? ('bar' as const) : ('marker' as const),
      ownStyle: toLook(`color ${index}`, `${index}`),
    }))
    const { series } = style(mixed, getAll(mixed, places))
    expect(series[2].style).toEqual({ fill: 'color 0' })
    expect(series[5].markerStyle).toEqual({
      fill: 'color 3',
      stroke: 'color 3',
      'stroke-width': '5',
    })
  })
})
