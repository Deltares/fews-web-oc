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
import { formatOutlineEntry, getOutlineRows } from './barOutline'
import { getBarGroups, getDrawnBars } from './barRows'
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

  it('stacks series without a run on the one run, but not on one of several', () => {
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

  it('does not add up a run without a number and one with a number', () => {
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
      start: [HOUR, HOUR],
      y: [3, 4],
    })
  })
})

describe('getOutlineRows', () => {
  const { series } = getConfig([
    ['rain', 'b'],
    ['snow', 'b'],
  ])
  const resources = {
    rain: resource([1, null, -2, 3]),
    snow: resource([4, 5, -1, null]),
  }

  it('stacks up and down from zero, and skips missing values', () => {
    const [rain, snow] = getOutlineRows(series, resources)
    expect(rain).toEqual({
      x: [-1, 0, HOUR, 2 * HOUR, 3 * HOUR],
      members: [
        [none, 1, none, -2, 3],
        [none, 0, none, 0, 0],
        [none, 1, none, -2, 3],
      ],
      values: [none, 1, none, -2, 3],
    })
    expect(snow.members).toEqual([
      [none, 5, 5, -3, none],
      [none, 1, 0, -2, none],
      [none, 5, 5, -3, none],
    ])
    expect(snow.values).toEqual([none, 4, 5, -1, none])
  })

  it('gives a hidden series no room', () => {
    const [, snow] = getOutlineRows(
      series,
      resources,
      ({ id }) => id === 'rain',
    )
    expect(snow.members).toEqual([
      [none, 4, 5, -1, none],
      [none, 0, 0, 0, none],
      [none, 4, 5, -1, none],
    ])
  })

  it('has no line along zero, only beside a bar', () => {
    const [{ members }] = getOutlineRows(series.slice(0, 1), {
      rain: resource([0, 0, 0, 2, 0, 0, 0]),
    })
    const [line, , top] = members as number[][]
    expect(line).toEqual([none, none, none, 0, 2, 0, none, none])
    expect(top).toEqual([none, 0, 0, 0, 2, 0, 0, 0])
  })

  it('has no rows without values', () => {
    expect(getOutlineRows(series.slice(0, 1), { rain: resource([]) })).toEqual([
      { x: [], members: [[], [], []], values: [] },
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

describe('formatOutlineEntry', () => {
  it.each([
    [1.25, 0.75],
    [0.1, 0.2],
    [0.005, 0.995],
  ])('has the value itself of %s with %s on it', (rain, snow) => {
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
      { one: resource([1]), rain: resource([rain]), snow: resource([snow]) },
    )
    const format = (index: number, kind = 'ensemble') =>
      formatOutlineEntry(
        {
          kind,
          mark: marks![index],
          hit: { index: 1 },
          markLabel: 'Name',
        } as unknown as TooltipEntryContext,
        () => 'mm',
      )
    expect(format(0)).toBeUndefined()
    expect(format(1)?.details).toEqual([{ key: 'value', text: `${rain} mm` }])
    expect(format(2)?.details).toEqual([{ key: 'value', text: `${snow} mm` }])
    expect(format(2, 'ensemblePart')).toBeNull()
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
