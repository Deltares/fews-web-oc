// @vitest-environment jsdom
import {
  createPlot,
  handleCache,
  type EnsembleMark,
  type TooltipEntryContext,
} from '@deltares/fews-web-oc-charts'
import type { TimeSeriesDisplaySubplot } from '@deltares/fews-pi-requests'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getBarLayout } from './barLayout'
import { getOutlineRows } from './barOutline'
import { getBarGroups, getDrawnBars } from './barRows'
import { formatBarEntry, getBarTime } from './barTooltip'
import { toPlotConfig } from './toPlotConfig'

const HOUR = 3_600_000
const none = Number.NaN

const getConfig = (
  items: [request: string, run?: string][],
  inverted = false,
) =>
  timeSeriesDisplayToChartConfig({
    items: items.map(([request, taskRunId]) => ({
      request,
      taskRunId,
      inverted,
      legend: request,
      type: 'line',
      lineStyle: 'bar',
      color: '#0000ff',
      visibleInLegend: true,
      visibleInPlot: true,
      yAxis: { axisPosition: 'left' },
    })),
  } as TimeSeriesDisplaySubplot)

const resource = (values: (number | null)[], first = 0) =>
  ({
    data: values.map((y, index) => ({
      x: new Date((first + index) * HOUR),
      y,
      flag: '0',
    })),
  }) as Series

const getIds = (items: { id: string }[]) => items.map(({ id }) => id)

describe('getBarGroups', () => {
  const getGroups = (
    items: [name: string, run?: string][],
    forecastLegend?: string,
  ) => getBarGroups(getConfig(items).series, forecastLegend).map(getIds)

  it('has a group for each run', () => {
    expect(
      getGroups([
        ['hindcast 1', 'a'],
        ['hindcast 2', 'b'],
        ['forecast 1', 'a'],
        ['forecast 2', 'b'],
        ['forecast 3', 'c'],
      ]),
    ).toEqual([
      ['hindcast 1', 'forecast 1'],
      ['hindcast 2', 'forecast 2'],
      ['forecast 3'],
    ])
  })

  it('has series without a run with the one run, but not with one of several', () => {
    expect(getGroups([['one', 'a'], ['measured']])).toEqual([
      ['one', 'measured'],
    ])
    expect(getGroups([['one', 'a'], ['measured'], ['two', 'b']])).toEqual([
      ['measured'],
      ['one'],
      ['two'],
    ])
    expect(getGroups([])).toEqual([])
  })

  it('has a run without a number apart from one with a number', () => {
    expect(getGroups([['measured'], ['Rain', 'a'], ['Rain [2]', 'b']])).toEqual(
      [['measured'], ['Rain'], ['Rain [2]']],
    )
    expect(
      getGroups([
        ['Rain', 'a'],
        ['Rain [2]', 'b'],
        ['Rain [3]', 'c'],
      ]),
    ).toEqual([['Rain'], ['Rain [2]'], ['Rain [3]']])
  })

  it('knows runs by their number when they have no task run', () => {
    const items: [string][] = [['Rain [1]'], ['Rain [2]'], ['Gauge [7]']]
    expect(getGroups(items, 'Model: [1] a\nModel: [2] b')).toEqual([
      ['Gauge [7]'],
      ['Rain [1]'],
      ['Rain [2]'],
    ])
    expect(getGroups(items)).toEqual([['Rain [1]', 'Rain [2]', 'Gauge [7]']])
  })
})

describe('getDrawnBars with several runs', () => {
  it('has the times of each run by itself', () => {
    const config = getConfig([
      ['one', 'a'],
      ['two', 'b'],
    ])
    const bars = getDrawnBars(config, {
      one: resource([1, 2]),
      two: resource([3, 4], 1),
    })
    expect(bars.get(config.series[0])?.x).toEqual([0, HOUR])
    expect(bars.get(config.series[1])).toEqual({
      x: [HOUR, 2 * HOUR],
      // Where the bar of the other run ends
      start: [0, HOUR],
      y: [3, 4],
    })
  })
})

describe('getOutlineRows', () => {
  const { series } = getConfig([
    ['rain', 'b'],
    ['snow', 'b'],
  ])
  const getRows = (values: Record<string, (number | null)[]>) => {
    const items = series.filter(({ id }) => id in values)
    const resources = Object.fromEntries(
      Object.entries(values).map(([id, all]) => [id, resource(all)]),
    )
    const layout = getBarLayout([items], { resources })
    return items.map((item) => getOutlineRows(layout.get(item)!))
  }

  it('goes up and down from zero, and skips missing values', () => {
    const [rain] = getRows({ rain: [1, null, -2, 3] })
    expect(rain).toEqual({
      x: [-1, 0, HOUR, 2 * HOUR, 3 * HOUR],
      members: [
        [none, 1, none, -2, 3],
        [none, 0, none, 0, 0],
        [none, 1, none, -2, 3],
      ],
      values: [1, 1, none, -2, 3],
      times: [0, 0, HOUR, 2 * HOUR, 3 * HOUR],
    })
  })

  it('has sides where it is not over the whole interval', () => {
    const [, snow] = getRows({ rain: [0, 1], snow: [0, 2] })
    // The edges of the bar in its place
    const from = 0.5 * HOUR
    const to = 0.95 * HOUR
    expect(snow).toEqual({
      x: [-1, 0, from - 1, from, to, to + 1, HOUR],
      members: [
        [none, none, none, 0, 2, 0, none],
        [none, 0, 0, 0, 0, 0, 0],
        [none, 0, 0, 0, 2, 0, 0],
      ],
      values: [0, 0, 2, 2, 2, 2, 2],
      times: [0, 0, HOUR, HOUR, HOUR, HOUR, HOUR],
    })
  })

  it('has no line along zero, only beside a bar', () => {
    const [{ members }] = getRows({ rain: [0, 0, 0, 2, 0, 0, 0] })
    const [line, , top] = members
    expect(line).toEqual([none, none, none, 0, 2, 0, none, none])
    expect(top).toEqual([none, 0, 0, 0, 2, 0, 0, 0])
  })

  it('has no rows without values', () => {
    expect(getRows({ rain: [] })).toEqual([
      { x: [], members: [[], [], []], values: [], times: [] },
    ])
  })
})

describe('the line of an outline', () => {
  const getControls = (count: number, domain?: [Date, Date]) => {
    const values = Array.from({ length: count }, () => 1)
    const config = getConfig([['measured'], ['one', 'a'], ['two', 'b']])
    const { marks } = toPlotConfig(
      config,
      {},
      defaultChartSettings.timeSeriesChart,
      { domain },
      {
        measured: resource(values),
        one: resource(values),
        two: resource(values),
      },
    )
    return (marks!.slice(1) as EnsembleMark[]).map(
      (mark) => mark.options.get().resolved.control,
    )
  }

  it('is dashed when another outline has the same color', () => {
    const [one, two] = getControls(3)
    expect(one).toMatchObject({ halo: 1 })
    expect(one).not.toHaveProperty('strokeDasharray', '5 3')
    expect(two).toMatchObject({ halo: 1, strokeDasharray: '5 3' })
  })

  it('has no halo while many bars are in view', () => {
    expect(getControls(300)).toMatchObject([{ halo: 0 }, { halo: 0 }])
    expect(getControls(300, [new Date(0), new Date(24 * HOUR)])).toMatchObject([
      { halo: 1 },
      { halo: 1 },
    ])
  })
})

describe('the tooltip of bars', () => {
  const config = getConfig([
    ['one', 'a'],
    ['rain', 'b'],
    ['snow', 'b'],
  ])
  const { marks } = toPlotConfig(
    config,
    {},
    defaultChartSettings.timeSeriesChart,
    {},
    {
      one: resource([1, 0.1]),
      rain: resource([0, 0.2]),
      snow: resource([0, 0.7]),
    },
  )
  const format = (index: number, hitIndex: number, kind: string) =>
    formatBarEntry(
      {
        kind,
        mark: marks![index],
        hit: { index: hitIndex },
        markLabel: 'Name',
      } as unknown as TooltipEntryContext,
      () => 'mm',
    )

  it('has the value of the series also beside its bar', () => {
    const getTexts = (index: number, rows: number[], kind: string) =>
      rows.map((row) => format(index, row, kind)?.details)
    const text = (value: string) => [{ key: 'value', text: value }]
    expect(getTexts(0, [0, 1], 'layer')).toEqual([text('1 mm'), text('0.1 mm')])
    // The room before the bar of the snow, the bar and the room after it
    expect(getTexts(2, [2, 3, 4, 5, 6], 'ensemble')).toEqual(
      Array(5).fill(text('0.7 mm')),
    )
  })

  it('has one row for an outline', () => {
    expect(format(1, 2, 'ensemblePart')).toBeNull()
  })

  it('has the time of the value also beside its bar', () => {
    const mark = marks![2] as EnsembleMark
    expect(getBarTime(mark, 0)).toBe(0)
    expect(getBarTime(mark, 0.475 * HOUR)).toBe(HOUR)
    expect(getBarTime(mark, HOUR)).toBe(HOUR)
  })
})

describe('the plot of two runs', () => {
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  function draw(
    config: ReturnType<typeof getConfig>,
    resources: Record<string, Series>,
  ) {
    vi.stubGlobal('ResizeObserver', Observer)
    vi.stubGlobal('IntersectionObserver', Observer)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }))
    const container = document.createElement('div')
    Object.defineProperties(container, {
      clientWidth: { value: 640 },
      clientHeight: { value: 320 },
    })
    document.body.append(container)
    const handles = handleCache()
    const build = (hiddenMarks?: ReadonlySet<string>) =>
      toPlotConfig(
        config,
        {},
        defaultChartSettings.timeSeriesChart,
        { handles, hiddenMarks },
        resources,
      )
    const plot = createPlot(container, build())
    return { plot, build }
  }
  afterEach(() => {
    document.body.replaceChildren()
    vi.unstubAllGlobals()
  })

  const runs = getConfig([
    ['one', 'a'],
    ['two', 'b'],
  ])

  it('has an axis for the highest bar, not for the sum', () => {
    const { plot } = draw(runs, {
      one: resource([1, 1.5]),
      two: resource([1, 1.4]),
    })
    expect(plot.scales.y0.scale.domain.get()).toEqual([0, 1.6])
    plot.destroy()
  })

  it.each([false, true])('keeps zero on the axis, reversed: %s', (reversed) => {
    const config = getConfig(
      [
        ['one', 'a'],
        ['two', 'b'],
      ],
      reversed,
    )
    const { plot } = draw(config, {
      one: resource([null, null]),
      two: resource([-6, -8]),
    })
    expect(plot.scales.y0.scale.domain.get()).toEqual([-8, 0])
    plot.destroy()
  })

  it('keeps the mark and what is hidden when the values change', () => {
    const resources = { one: resource([1, 1.5]), two: resource([1, 1.5]) }
    const { plot, build } = draw(runs, resources)
    const [, before] = build().marks!
    const entry = plot.legend.entries
      .get()
      .find(({ label }) => label === 'two')!
    plot.legend.setVisible(entry.id, false)
    resources.two = resource([1, 9])
    const next = build(new Set(['1:two']))
    expect(next.marks![1]).toBe(before)
    plot.update(next)
    expect(
      plot.legend.entries.get().find(({ id }) => id === entry.id)?.visibility,
    ).toBe('hidden')
    expect(plot.scales.y0.scale.domain.get()).toEqual([0, 1.6])
    plot.destroy()
  })
})
