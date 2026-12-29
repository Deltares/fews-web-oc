import type { TimeSeriesDisplaySubplot } from '@deltares/fews-pi-requests'
import {
  handleCache,
  type BarMark,
  type PlotConfig,
} from '@deltares/fews-web-oc-charts'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import { defaultChartSettings } from '@/lib/topology/componentSettings'
import { toPlotConfig } from './toPlotConfig'

const HOUR = 3_600_000
const HOURS = 100

const scenes: Record<string, [name: string, run?: string][]> = {
  'one run with 3 series': [
    ['Rain [1]', 'a'],
    ['Snow [1]', 'a'],
    ['Hail [1]', 'a'],
  ],
  '3 runs': [
    ['Rain [1]', 'a'],
    ['Rain [2]', 'b'],
    ['Rain [3]', 'c'],
  ],
  'measurements and 2 runs with 2 series': [
    ['Measured'],
    ['Rain [1]', 'a'],
    ['Snow [1]', 'a'],
    ['Rain [2]', 'b'],
    ['Snow [2]', 'b'],
  ],
}

function getConfig(items: [name: string, run?: string][]) {
  return timeSeriesDisplayToChartConfig({
    items: items.map(([legend, taskRunId], index) => ({
      request: `s${index}`,
      taskRunId,
      legend,
      type: 'line',
      lineStyle: 'bar',
      color: '#0000ff',
      visibleInLegend: true,
      visibleInPlot: true,
      yAxis: { axisPosition: 'left' },
    })),
  } as TimeSeriesDisplaySubplot)
}
const resources = Object.fromEntries(
  Array.from({ length: 5 }, (_, index) => [
    `s${index}`,
    {
      data: Array.from({ length: HOURS + 1 }, (_, hour) => ({
        x: new Date(hour * HOUR),
        y: index + 1,
        flag: '0',
      })),
    } as Series,
  ]),
)

/** What a user sees of each series, by its place in the chart */
function getLooks({ marks }: PlotConfig) {
  const bars = marks as BarMark[]
  return new Map(
    bars.map((mark) => {
      const { fill, stroke, strokeWidth, opacity } = mark.options.get().resolved
      return [mark.id, JSON.stringify([fill, stroke, strokeWidth, opacity])]
    }),
  )
}

describe.each(Object.entries(scenes))('the bars of %s', (_, items) => {
  it('have a symbol with a line that is wide enough to see', () => {
    const { marks } = toPlotConfig(
      getConfig(items),
      {},
      defaultChartSettings.timeSeriesChart,
      { domain: [new Date(0), new Date(HOURS * HOUR)], plotWidth: 100 },
      resources,
    )
    for (const mark of marks as BarMark[]) {
      const { opacity, symbol } = mark.options.get().resolved
      expect(symbol?.strokeWidth).toBe(opacity < 1 ? 1 : undefined)
    }
  })

  it.each([
    ['with room', 2000],
    ['too narrow for the runs', 450],
    ['crowded', 100],
  ])('look the same when another is hidden, %s', (_, plotWidth) => {
    const config = getConfig(items)
    const handles = handleCache()
    const get = (hidden: string[]) =>
      getLooks(
        toPlotConfig(
          config,
          {},
          defaultChartSettings.timeSeriesChart,
          {
            domain: [new Date(0), new Date(HOURS * HOUR)],
            plotWidth,
            handles,
            hiddenMarks: new Set(hidden),
          },
          resources,
        ),
      )
    const looks = get([])
    expect(looks.size).toBe(items.length)
    const ids = [...looks.keys()] as string[]
    for (const id of ids) {
      expect(get([id])).toEqual(looks)
      // Only this one is left
      expect(get(ids.filter((other) => other !== id))).toEqual(looks)
      expect(get([])).toEqual(looks)
    }
  })
})
