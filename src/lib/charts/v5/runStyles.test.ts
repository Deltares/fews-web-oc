import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { getRunPattern } from './runPattern'
import { addRunStyles } from './runStyles'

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
    severalLines = new Set<string>(),
  } = {},
) {
  const chart = { id: 'chart', title: '', series }
  const charts = [chart]
  const styled = addRunStyles({
    charts,
    runs,
    forecastLegend,
    resources,
    severalLines,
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
    const severalLines = new Set<string>()
    const { series } = style(items, { resources, severalLines })
    expect(series.map((item) => item.style.stroke)).toEqual(
      Array(4).fill('blue'),
    )
    expect(new Set(series.map(({ runLine }) => runLine?.line)).size).toBe(4)
    // Also after a zoom to a time without the values of one
    const zoomed = style(items.slice(0, 2), { resources, severalLines })
    expect(zoomed.series[0].style.stroke).toBe('blue')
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
