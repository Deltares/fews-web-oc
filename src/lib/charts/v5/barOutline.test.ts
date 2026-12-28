// @vitest-environment jsdom
import { createPlot, handleCache } from '@deltares/fews-web-oc-charts'
import type { TimeSeriesDisplaySubplot } from '@deltares/fews-pi-requests'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getOutlineRows } from './barOutline'
import { getBarRuns, getDrawnBars } from './barRows'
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

describe('getBarRuns', () => {
  it('stacks one run, and outlines each other one', () => {
    const { series } = getConfig([
      ['hindcast 1', 'a'],
      ['hindcast 2', 'b'],
      ['forecast 1', 'a'],
      ['forecast 2', 'b'],
      ['forecast 3', 'c'],
    ])
    const { filled, outlined } = getBarRuns(series)
    expect(getIds(filled)).toEqual(['hindcast 1', 'forecast 1'])
    expect(outlined.map(getIds)).toEqual([
      ['hindcast 2', 'forecast 2'],
      ['forecast 3'],
    ])
  })

  it('keeps series without a run with the first one', () => {
    const { series } = getConfig([['measured'], ['one', 'a'], ['two', 'b']])
    const { filled, outlined } = getBarRuns(series)
    expect(getIds(filled)).toEqual(['measured', 'one'])
    expect(outlined.map(getIds)).toEqual([['two']])
    expect(getBarRuns(series.slice(0, 1)).outlined).toEqual([])
    expect(getBarRuns([])).toEqual({ filled: [], outlined: [] })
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
      ],
    })
    expect(snow.members).toEqual([
      [none, 5, 5, -3, none],
      [none, 1, 0, -2, none],
    ])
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
    ])
  })

  it('has no rows without values', () => {
    expect(getOutlineRows(series.slice(0, 1), { rain: resource([]) })).toEqual([
      { x: [], members: [[], []] },
    ])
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
