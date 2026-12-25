import { describe, expect, it } from 'vitest'
import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import {
  getImageFileName,
  getPlotImageLegend,
  getPlotImageText,
  getVisibleMarkIds,
  type PlotImageContext,
} from '@/lib/charts/v5/plotImage'
import type { DisplayRun } from '@/lib/runs/displayRuns'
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
    series: { a: resource('Harbour'), b: resource('Weir') },
    visibleIds: ['0:a'],
    runs,
    hasAxisTitles: true,
    now: t0,
    locale: 'en-GB',
    ...extra,
  }
}

const t = (key: string, named: Record<string, unknown> = {}) =>
  [key, ...Object.values(named)].join('|')

const keys = (lines: string[]) => lines.map((line) => line.split('|')[0])

describe('getPlotImageText', () => {
  it('names only the location, run and unit of visible series', () => {
    const text = getPlotImageText(context(), t)

    expect(text.lines[0]).toBe('charts.image.location|Harbour')
    expect(text.lines[1]).toMatch(/^charts\.image\.run\|1\|Coast\|/)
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

  it('has the period with its time zone, and no run for a profile', () => {
    const period: [Date, Date] = [t0, new Date('2026-12-25T01:00:00Z')]
    expect(keys(getPlotImageText(context({ period }), t).lines)).toEqual(
      expect.arrayContaining(['charts.image.period', 'charts.image.timeZone']),
    )
    expect(
      keys(getPlotImageText(context({ profileTime: t0 }), t).lines),
    ).toEqual([
      'charts.image.location',
      'charts.image.time',
      'charts.image.madeOn',
    ])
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
    expect(getPlotImageLegend(entries).map((item) => item.label)).toEqual([
      'Level',
    ])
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
