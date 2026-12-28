import { afterEach, describe, expect, it } from 'vite-plus/test'
import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { LegendItem } from '@/lib/charts/v5/legend'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import {
  getChartImageTitle,
  getImageFileName,
  getImageWidth,
  getPlotImageLegend,
  getPlotImageText,
  getVisibleMarkIds,
  type PlotImageContext,
} from '@/lib/charts/v5/plotImage'
import { getDisplayRuns, type DisplayRun } from '@/lib/runs/displayRuns'
import type { TaskRun } from '@/lib/taskruns'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'

const t0 = new Date('2026-12-24T01:00:00Z')

function resource(location?: string, unit = 'm') {
  const series = new Series(new SeriesUrlRequest('test', '/series'))
  series.header = { location, unit }
  return series
}

function item(id: string, name: string): ChartSeries {
  return {
    id,
    name,
    dataResources: [id],
    type: 'line',
    options: {
      x: { key: 'x', axisIndex: 0 },
      y: { key: 'y', axisIndex: 0 },
    },
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    style: {},
  }
}

const config: ChartConfig = {
  id: 'chart',
  title: '',
  yAxis: [{ kind: 'value', label: 'Water level' }],
  series: [item('a', 'Level [1]'), item('b', 'Level [2]')],
}

const runs: DisplayRun[] = [
  { key: 'one', index: 1, name: 'Coast', t0 },
  { key: 'two', index: 2, name: 'River', t0 },
]

function context(extra: Partial<PlotImageContext> = {}): PlotImageContext {
  return {
    config,
    series: { a: t0Of(resource('Harbour')), b: t0Of(resource('Weir')) },
    forecastLegend: 'Coast: [1]\nRiver: [2]',
    visibleIds: ['0:a'],
    runs,
    hasAxisTitles: true,
    now: t0,
    locale: 'en-GB',
    ...extra,
  }
}

const t = (key: string, named: Record<string, unknown> = {}) =>
  [key, ...Object.values(named).filter((value) => value !== undefined)].join(
    '|',
  )

const t0Of = (series: Series, date = t0) => {
  series.header.forecastDate = date
  return series
}

const runLines = (lines: string[]) =>
  lines.filter((line) => /run|Run|nonCurrent/.test(line))

const keys = (lines: string[]) => lines.map((line) => line.split('|')[0])

describe('getPlotImageText', () => {
  it('names only the location, run and unit of visible series', () => {
    const text = getPlotImageText(context(), t)

    expect(text.lines[0]).toBe('charts.image.location|Harbour')
    expect(text.lines[1]).toMatch(/^charts\.image\.indexedRun\|1\|Coast\|/)
    expect(text.unit).toBe('m')
    expect(text.title).toBe('Water level')
  })

  it('names each run when the chart has more than one', () => {
    const text = getPlotImageText(context({ visibleIds: ['0:a', '1:b'] }), t)

    expect(text.lines.slice(1, 3)).toEqual([
      expect.stringMatching(/^charts\.image\.indexedRun\|1\|Coast\|/),
      expect.stringMatching(/^charts\.image\.indexedRun\|2\|River\|/),
    ])
  })

  it('leaves out the lines without data', () => {
    const text = getPlotImageText(context({ series: {}, runs: [] }), t)

    expect(keys(text.lines)).toEqual(['charts.image.madeOn'])
    expect(text.unit).toBeUndefined()
  })

  it('has the period with its time zone', () => {
    const period: [Date, Date] = [t0, new Date('2026-12-25T01:00:00Z')]
    expect(keys(getPlotImageText(context({ period }), t).lines)).toEqual(
      expect.arrayContaining(['charts.image.period', 'charts.image.timeZone']),
    )
  })

  it('has the time of a vertical profile, and no run', () => {
    const profile = resource('Harbour')
    profile.profileTime = t0
    const text = getPlotImageText(context({ series: { a: profile } }), t)

    expect(keys(text.lines)).toEqual([
      'charts.image.location',
      'charts.image.time',
      'charts.image.madeOn',
    ])
    expect(text.profileTime).toBe(t0)
  })

  it('does not repeat a unit that an axis title names', () => {
    const titled = {
      ...config,
      yAxis: [{ kind: 'value' as const, label: 'Water level [m]' }],
    }

    expect(
      getPlotImageText(context({ config: titled }), t).unit,
    ).toBeUndefined()
    expect(
      getPlotImageText(context({ config: titled, hasAxisTitles: false }), t)
        .unit,
    ).toBe('m')
  })
})

describe('the run lines', () => {
  const both = { visibleIds: ['0:a', '1:b'] }
  const series = (first: ChartSeries, second: ChartSeries) => ({
    ...config,
    series: [first, second],
  })

  it('numbers a run when another series has no known run', () => {
    // Run 2 was left out, e.g. without a T0
    const text = getPlotImageText(context({ ...both, runs: [runs[0]] }), t)

    expect(runLines(text.lines)).toEqual([
      expect.stringMatching(/^charts\.image\.indexedRun\|1\|Coast\|/),
    ])
  })

  it('numbers the run of a forecast next to an observed series', () => {
    const text = getPlotImageText(
      context({
        ...both,
        config: series(item('a', 'Level [1]'), item('b', 'Observed level')),
        runs: [runs[0]],
      }),
      t,
    )

    expect(runLines(text.lines)).toEqual([
      expect.stringMatching(/^charts\.image\.indexedRun\|1\|/),
    ])
  })

  it('names the series of a run that has no number', () => {
    const run = { ...runs[0], index: undefined, taskRunId: 'task' }
    const forecast = { ...item('a', 'Forecast level'), taskRunId: 'task' }
    const text = getPlotImageText(
      context({
        ...both,
        config: series(forecast, item('b', 'Observed level')),
        runs: [run],
      }),
      t,
    )

    expect(runLines(text.lines)).toEqual([
      expect.stringMatching(/^charts\.image\.seriesRun\|Forecast level\|/),
    ])
  })

  it('leaves the run out when series cannot be told apart', () => {
    const run = { ...runs[0], index: undefined, taskRunId: 'task' }
    const forecast = { ...item('a', 'Level'), taskRunId: 'task' }
    const text = getPlotImageText(
      context({
        ...both,
        config: series(forecast, item('b', 'Level')),
        runs: [run],
      }),
      t,
    )

    expect(runLines(text.lines)).toEqual([])
  })

  it('does not take a forecast date for a run', () => {
    const text = getPlotImageText(
      context({
        config: series(item('a', 'Observed level'), item('b', 'Other')),
        series: { a: t0Of(resource()) },
        runs: [runs[0]],
      }),
      t,
    )

    expect(runLines(text.lines)).toEqual([])
    expect(text.runs).toEqual([])
  })

  it('knows the series of the layers of stacked bars', () => {
    const entry = (id: string) =>
      ({
        id,
        label: id,
        visibility: 'visible',
        children: [],
      }) as unknown as LegendEntry
    const ids = getVisibleMarkIds([
      entry('0:a:0'),
      entry(`Flow (y0)::layer:${encodeURIComponent('1:b')}`),
    ])
    const text = getPlotImageText(context({ visibleIds: ids }), t)

    expect(ids).toEqual(['0:a:0', '1:b'])
    expect(runLines(text.lines)).toHaveLength(2)
    expect(text.lines[0]).toBe('charts.image.location|Harbour, Weir')
  })

  it('says that a run is not current', () => {
    const text = getPlotImageText(
      context({ runs: [{ ...runs[0], isCurrent: false }] }),
      t,
    )

    expect(runLines(text.lines)[0]).toMatch(/, workflow\.nonCurrent$/)
  })
})

describe('the time zone line', () => {
  afterEach(() => setDisplayTimeZone('system'))

  it('names both times when the clock changes twice in the period', () => {
    setDisplayTimeZone('Europe/Amsterdam')
    const period: [Date, Date] = [
      new Date('2026-01-01T00:00:00Z'),
      new Date('2026-12-31T00:00:00Z'),
    ]
    const text = getPlotImageText(context({ period }), t)

    expect(text.lines).toContain(
      'charts.image.timeZone|CET / CEST (Europe/Amsterdam)',
    )
  })
})

describe('an image of many series', () => {
  const entries = Array.from({ length: 60 }, (_, index) => ({
    id: `${index}`,
    label: `Series ${index}`,
    visibility: index < 50 ? 'visible' : 'hidden',
    children: [],
    symbol: {},
  })) as unknown as LegendEntry[]

  it('has 40 legend entries and counts the other visible ones', () => {
    const legend = getPlotImageLegend(entries, t)

    expect(legend).toHaveLength(41)
    expect(legend.at(-1)).toEqual({ label: 'charts.image.moreSeries|10' })
  })

  it('is wider', () => {
    expect(getImageWidth(300, entries.slice(0, 20))).toBe(640)
    expect(getImageWidth(300, entries.slice(0, 21))).toBe(1200)
    expect(getImageWidth(1500, entries)).toBe(1500)
  })

  it('has five locations and counts the others', () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      item(`s${index}`, `Series ${index}`),
    )
    const text = getPlotImageText(
      context({
        config: { ...config, series: many },
        series: Object.fromEntries(
          many.map(({ id }) => [id, resource(`At ${id}`)]),
        ),
        visibleIds: many.map(({ id }, index) => `${index}:${id}`),
      }),
      t,
    )

    expect(text.lines[0]).toBe(
      'charts.image.location|At s0, At s1, At s2, At s3, At s4, charts.image.more|3',
    )
  })
})

describe('legend of the image', () => {
  const entry = (
    id: string,
    visibility: string,
    children: unknown[] = [],
    label = id,
  ) =>
    ({
      id,
      label,
      visibility,
      children,
      symbol: {},
    }) as unknown as LegendEntry
  const entries = [
    entry(
      'group:a',
      'visible',
      [entry('0:a', 'visible'), entry('1:a', 'hidden')],
      'Level',
    ),
    entry('group:b', 'hidden', [entry('2:b', 'hidden')], 'Flow'),
    entry('3:c', 'visible'),
  ]

  it('has the visible marks and the named visible entries', () => {
    expect(getVisibleMarkIds(entries)).toEqual(['0:a', '3:c'])
    expect(getPlotImageLegend(entries, t).map((item) => item.label)).toEqual([
      'Level',
    ])
  })
})

describe('thresholds in the image', () => {
  const entries = [
    { id: '0:a', label: 'Level', visibility: 'visible', children: [] },
    {
      id: 'group:weboc%3Athresholds',
      label: 'weboc:thresholds',
      visibility: 'visible',
      children: [{ id: 'threshold:y0:1:High', visibility: 'visible' }],
    },
  ] as unknown as LegendEntry[]
  const level = (id: string, hidden: boolean, groupId?: string) => ({
    id: `${id}@${groupId}`,
    name: id,
    value: '1 m',
    hidden,
    lineIds: [id],
    groupId,
    symbol: { type: 'line' },
  })

  it('are not series, so the texts are about the series only', () => {
    expect(getVisibleMarkIds(entries)).toEqual(['0:a'])
  })

  it('are listed after the series, without the hidden ones', () => {
    const getThresholdItems = () =>
      [
        { levels: [level('High', false, 'a'), level('Low', true, 'a')] },
        { levels: [level('High', false, 'b'), level('', false)] },
      ] as unknown as LegendItem[]
    expect(
      getPlotImageLegend(entries, t, { getThresholdItems }).map(
        ({ label }) => label,
      ),
    ).toEqual(['Level', 'High: 1 m', '1 m'])
  })
})

describe('getImageFileName', () => {
  it('removes characters that a file name cannot have', () => {
    expect(getImageFileName(' Level: a/b\\c "d"? <e> |f*. ')).toBe(
      'Level a b c d e f.png',
    )
  })

  it('has a name for a chart without a title', () => {
    expect(getImageFileName('..')).toBe('chart.png')
  })

  it('is not longer than a file name can be', () => {
    expect(getImageFileName('a'.repeat(400)).length).toBeLessThan(130)
  })
})

describe('getImageFileName for other names', () => {
  it('does not cut an emoji in half', () => {
    const name = getImageFileName(`${'a'.repeat(118)}👩‍🔬`)

    expect(name).toBe(`${'a'.repeat(118)}.png`)
  })

  it('avoids the names that Windows reserves', () => {
    expect(getImageFileName('CON')).toBe('_CON.png')
    expect(getImageFileName('nul.backup')).toBe('_nul.backup.png')
    expect(getImageFileName('Console')).toBe('Console.png')
  })

  it('differs between the charts of one display', () => {
    const chart = (label: string): ChartConfig => ({
      ...config,
      yAxis: [{ kind: 'value', label }],
    })
    const charts = [chart('Level'), chart('Flow'), chart('Flow')]

    expect(
      charts.map((one) => getChartImageTitle(one, charts, 'Lock')),
    ).toEqual(['Lock – Level', 'Lock – Flow 2', 'Lock – Flow 3'])
    expect(getChartImageTitle(charts[0], [charts[0]], 'Lock')).toBe('Lock')
  })
})

describe('a number in the name of an observed series', () => {
  const forecast = { ...item('a', 'Level [1]'), taskRunId: 'task' }
  const observed = item('b', 'Pump [1] observed')
  const series = {
    a: t0Of(resource('Harbour')),
    b: resource('Weir'),
  }

  for (const forecastLegend of [undefined, 'Coast: [1]']) {
    const legend = forecastLegend ? 'with' : 'without'
    const linesOf = (visibleIds: string[]) => {
      const display = [forecast, observed]
      const displayRuns = getDisplayRuns({
        series: display,
        resources: series,
        taskRuns: [
          {
            taskRunId: 'task',
            workflowId: 'Coast',
            timeZeroTimestamp: t0.getTime(),
            isCurrent: true,
          } as TaskRun,
        ],
        taskRunIds: ['task'],
        forecastLegend,
      })
      expect(displayRuns).toHaveLength(1)
      const text = getPlotImageText(
        context({
          config: { ...config, series: display },
          series,
          runs: displayRuns,
          forecastLegend,
          visibleIds,
        }),
        t,
      )
      return runLines(text.lines)
    }

    it(`does not make it part of the run, ${legend} a forecast legend`, () => {
      expect(linesOf(['0:a', '1:b'])).toEqual([
        expect.not.stringMatching(/^charts\.image\.run\|/),
      ])
      expect(linesOf(['1:b'])).toEqual([])
    })
  }
})

describe('the number and name of a run', () => {
  it('numbers the only visible run when the display has more', () => {
    const text = getPlotImageText(context({ visibleIds: ['1:b'] }), t)

    expect(runLines(text.lines)).toEqual([
      expect.stringMatching(/^charts\.image\.indexedRun\|2\|River\|/),
    ])
  })

  it('leaves the run out when a series of it has no name', () => {
    const run = { ...runs[0], index: undefined, taskRunId: 'task' }
    const unnamed = { ...item('a', ''), taskRunId: 'task' }
    const text = getPlotImageText(
      context({
        config: { ...config, series: [unnamed, item('b', 'Observed')] },
        visibleIds: ['0:a', '1:b'],
        runs: [run],
      }),
      t,
    )

    expect(runLines(text.lines)).toEqual([])
  })
})
