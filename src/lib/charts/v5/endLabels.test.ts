import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import {
  getFreeTop,
  getLineEnds,
  getPlotLines,
  placeEndLabels,
  type Box,
  type EndLabelOptions,
  type LineEnd,
  type LinePoint,
} from './endLabels'

function toSeries(...values: [hour: number, y: number | null][]) {
  const series = new Series(new SeriesUrlRequest('test', '/series'))
  series.data = values.map(([hour, y]) => ({
    x: new Date(hour),
    y,
    flag: '0',
  }))
  return series
}
const line = (
  id: string,
  runLine: ChartSeries['runLine'],
  options: Partial<ChartSeries> = {},
): ChartSeries => ({
  id,
  dataResources: [id],
  name: id,
  type: 'line',
  options: { x: { key: 'x', axisIndex: 0 }, y: { key: 'y', axisIndex: 0 } },
  unit: '',
  style: { stroke: 'red' },
  visibleInLegend: true,
  visibleInPlot: true,
  visibleInTable: true,
  runLine,
  ...options,
})
const chart = (...series: ChartSeries[]) => ({ id: 'a', title: '', series })
const always: [number, number] = [0, 100]
const never = () => false
const getEnds = (...options: Parameters<typeof getPlotLines>) =>
  getLineEnds(getPlotLines(...options))

describe('getLineEnds', () => {
  const run = { text: '[1]', line: '0:0' }

  it('has one end for a hindcast and its forecast, the last', () => {
    const resources = {
      hindcast: toSeries([1, 5], [2, 6]),
      forecast: toSeries([2, 6], [3, 7]),
    }
    const config = chart(line('forecast', run), line('hindcast', run))
    expect(getEnds(config, resources, always, never)).toMatchObject([
      {
        text: '[1]',
        points: [{ time: 2 }, { time: 3, value: 7 }],
        color: 'red',
      },
    ])
    // Without the forecast the number is at the end of the hindcast
    expect(
      getEnds(config, resources, always, (_, index) => index === 0),
    ).toMatchObject([{ points: [{ time: 1 }, { time: 2, value: 6 }] }])
  })

  it('is the last value in view, not a missing one', () => {
    const resources = { a: toSeries([1, 5], [2, 6], [3, null], [4, 8]) }
    const config = chart(line('a', run))
    const getTime = (end: number) =>
      getEnds(config, resources, [0, end], never).map(
        ({ points }) => points.at(-1)!.time,
      )
    expect(getTime(4)).toEqual([4])
    expect(getTime(3)).toEqual([2])
    expect(getTime(0)).toEqual([])
  })

  it('knows where values are missing in the line', () => {
    const resources = { a: toSeries([1, 5], [2, null], [3, 7], [4, 8]) }
    expect(getEnds(chart(line('a', run)), resources, always, never)).toEqual([
      expect.objectContaining({
        points: [
          { time: 1, value: 5 },
          { time: 3, value: 7, isAfterGap: true },
          { time: 4, value: 8 },
        ],
      }),
    ])
  })

  it('leaves out bars, series without a run and what is not in the plot', () => {
    const resources = { a: toSeries([1, 5]) }
    for (const item of [
      line('a', undefined),
      line('a', run, { type: 'bar' }),
      line('a', run, { visibleInPlot: false }),
    ])
      expect(getEnds(chart(item), resources, always, never)).toEqual([])
  })
})

describe('getPlotLines', () => {
  it('has measurements that are dots, which have no number', () => {
    const run = { text: '[1]', line: '0:0' }
    const resources = { a: toSeries([1, 5], [2, 6]), b: toSeries([1, 5]) }
    const config = chart(
      line('a', run),
      // The dots of the same run, and those of measurements
      line('a', run, { type: 'marker' }),
      line('b', undefined, { type: 'marker' }),
    )
    const lines = getPlotLines(config, resources, always, never)
    expect(lines.map(({ id, isDots }) => [id, isDots])).toEqual([
      ['end-label:0:0', false],
      ['end-label:0:0', true],
      [undefined, true],
    ])
    expect(getLineEnds(lines)).toHaveLength(1)
  })

  it('has the lines without a run too, and both parts of a run', () => {
    const run = { text: '[1]', line: '0:0' }
    const resources = { a: toSeries([1, 5]), b: toSeries([1, 6]) }
    const config = chart(
      line('a', undefined),
      line('b', run),
      line('a', run),
      line('b', undefined, { type: 'bar' }),
    )
    const lines = getPlotLines(config, resources, always, never)
    expect(lines.map(({ id }) => id)).toEqual([
      undefined,
      'end-label:0:0',
      'end-label:0:0',
    ])
  })
})

describe('placeEndLabels', () => {
  /** A line through points, in pixels */
  const line = (
    text: string,
    ...points: [x: number, y: number][]
  ): LineEnd => ({
    id: text,
    text,
    yScale: 'y0',
    points: points.map(([time, value]) => ({ time, value })),
    color: undefined,
  })
  const flat = (text: string, y: number, end = 200) =>
    line(text, [0, y], [end, y])
  const WIDTH = 16
  const options = {
    project: ({ time, value }: LinePoint) => ({ x: time, y: value }),
    measure: () => WIDTH,
    plot: { x: 0, y: 0, width: 200, height: 100 },
  }
  /** The left side and the middle of each label */
  const place = (
    ends: LineEnd[],
    obstacles: Box[] = [],
    more: Partial<EndLabelOptions> = {},
  ) =>
    Object.fromEntries(
      placeEndLabels(ends, { ...options, ...more, obstacles }).map(
        ({ text, time, value, dx, dy }) => [
          text,
          { x: time + dx, y: value + dy },
        ],
      ),
    )

  it('is right of the end, or above it at the edge of the plot', () => {
    expect(place([flat('a', 50, 50), flat('b', 20)])).toEqual({
      a: { x: 54, y: 50 },
      b: { x: 182, y: 11 },
    })
  })

  it('stays with its line when a name lies on the end', () => {
    const name = { x: 100, y: 30, width: 90, height: 40 }
    const { a } = place([flat('a', 50)], [name])
    expect(a.x + WIDTH).toBeLessThanOrEqual(name.x)
    expect(Math.abs(a.y - 50)).toBeLessThanOrEqual(12)
  })

  it('is left out when no place beside its line is free', () => {
    const name = { x: 0, y: 30, width: 200, height: 40 }
    expect(place([flat('a', 50), flat('b', 10)], [name])).toEqual({
      b: { x: 182, y: 19 },
    })
  })

  it('is not on a line that goes on after the end at the same height', () => {
    const { a } = place([flat('a', 50, 50), flat('b', 50)])
    expect(Math.abs(a.y - 50)).toBeGreaterThanOrEqual(6)
    // There is only the other line after the end
    expect(a.x + WIDTH / 2).toBeLessThanOrEqual(50)
  })

  it('is never nearer to the line of another run', () => {
    const lines = [30, 33, 36, 39].map((y, index) => flat(`${index}`, y))
    const places = place(lines)
    // Those between the others have no place of their own
    expect(Object.keys(places)).toEqual(['0', '3'])
    expect(places[0].y).toBeLessThan(30)
    expect(places[3].y).toBeGreaterThan(39)
  })

  it('has a place where lines that meet at the end are apart', () => {
    const lines = [
      line('up', [0, 10], [200, 50]),
      line('middle', [0, 50], [200, 50]),
      line('down', [0, 90], [200, 50]),
    ]
    const places = place(lines)
    expect(Object.keys(places)).toHaveLength(3)
    const heights: Record<string, (x: number) => number> = {
      up: (x) => 10 + x / 5,
      middle: () => 50,
      down: (x) => 90 - x / 5,
    }
    for (const [text, { x, y }] of Object.entries(places)) {
      const center = x + WIDTH / 2
      const own = Math.abs(y - heights[text](center))
      expect(own).toBeLessThanOrEqual(14)
      for (const height of Object.values(heights))
        expect(own).toBeLessThanOrEqual(Math.abs(y - height(center)) + 1)
    }
  })

  it('is at the side of a steep line, not on it', () => {
    const { a } = place([line('a', [90, 0], [110, 100])])
    const x = 90 + a.y / 5
    expect(a.x > x || a.x + WIDTH < x).toBe(true)
  })

  it('has the numbers of equal lines beside each other', () => {
    const places = place([1, 2, 3].map((index) => flat(`${index}`, 50)))
    const boxes = Object.values(places)
    expect(boxes).toHaveLength(3)
    for (const { y } of boxes) expect(Math.abs(y - 50)).toBeLessThanOrEqual(12)
  })

  it('is not where values of its line are missing', () => {
    const { points, ...rest } = line(
      'a',
      [0, 50],
      [60, 50],
      [170, 50],
      [174, 50],
    )
    const gap = { ...points[2], isAfterGap: true }
    const end = { ...rest, points: [...points.slice(0, 2), gap, points[3]] }
    // Nothing is free at the end
    const { a } = place([end], [{ x: 150, y: 30, width: 50, height: 40 }])
    expect(a.x + WIDTH / 2).toBeLessThanOrEqual(60)
  })

  it('keeps off a line without a number, as that of measurements', () => {
    const { a } = place([flat('a', 50, 100)], [], {
      plotLines: [flat('a', 50, 100), { ...flat('', 50), id: undefined }],
    })
    // Not on it, and not to be read as its number
    expect(Math.abs(a.y - 50)).toBeGreaterThanOrEqual(5)
    expect(a.x + WIDTH / 2).toBeLessThanOrEqual(100)
    const near = { ...flat('', 40), id: undefined }
    const other = place([flat('a', 50)], [], {
      plotLines: [flat('a', 50), near],
    })
    expect(other.a.y).toBeGreaterThan(50)
  })

  it('keeps off measurements that are dots', () => {
    const own = flat('a', 50)
    const placeBeside = (every: number, y: number) => {
      const times = Array.from(
        { length: 200 / every },
        (_, index) => 20 + index * every,
      )
      const points = times.map((time): [number, number] => [time, y])
      const dots = { ...line('', ...points), id: undefined, isDots: true }
      return place([own], [], { plotLines: [own, dots] }).a
    }
    // Above the line, where the number is without them
    for (const y of [38, 41, 44]) {
      expect(placeBeside(10, y).y).toBeGreaterThan(50)
      // There is room between dots that are far apart
      expect(placeBeside(50, y)).toEqual({ x: 182, y: 41 })
    }
  })

  it('is not on the line of a level', () => {
    const level = { x: 0, y: 52, width: 200, height: 0 }
    const { a } = place([flat('a', 50, 100)], [level])
    expect(Math.abs(a.y - 52)).toBeGreaterThanOrEqual(7)
  })

  it('is nearer to its own line than to one that crosses it', () => {
    // All places but those around the crossing are taken
    const names = [
      { x: 0, y: 0, width: 80, height: 100 },
      { x: 120, y: 0, width: 80, height: 100 },
    ]
    for (let slope = 6; slope <= 60; slope += 2) {
      const lines = [
        flat('a', 50),
        line('b', [0, 50 - slope], [200, 50 + slope]),
      ]
      for (const [text, { x, y }] of Object.entries(place(lines, names))) {
        const getDistance = (index: number) => {
          const [from, to] = lines[index].points.map(({ value }) => value)
          const steps = Array.from({ length: 401 }, (_, step) => step / 2)
          return Math.min(
            ...steps.map((at) => {
              const height = from + ((to - from) * at) / 200
              const across = Math.max(x - at, at - x - WIDTH, 0)
              return Math.hypot(across, Math.max(Math.abs(height - y) - 5, 0))
            }),
          )
        }
        const [own, other] = text === 'a' ? [0, 1] : [1, 0]
        expect(getDistance(own)).toBeLessThan(getDistance(other))
      }
    }
  })

  it('stays at its place in a zoom while that is right', () => {
    const lines = [line('a', [0, 80], [100, 20], [200, 40])]
    const name = { x: 150, y: 0, width: 50, height: 100 }
    const previous = placeEndLabels(lines, { ...options, obstacles: [name] })
    // The name is gone, so the end of the line is free
    expect(placeEndLabels(lines, { ...options, previous })).toEqual(previous)
    expect(placeEndLabels(lines, options)).not.toEqual(previous)
    // Another name lies on it now
    const [{ time, dx }] = previous
    const cover = { x: time + dx, y: 0, width: 5, height: 100 }
    const [other] = placeEndLabels(lines, {
      ...options,
      previous,
      obstacles: [cover],
    })
    expect(other).toBeDefined()
    expect(other).not.toEqual(previous[0])
  })

  it('has no label for a line above or below the plot', () => {
    expect(place([flat('a', -15)])).toEqual({})
  })
})

describe('getFreeTop', () => {
  const plot = { x: 0, y: 10, width: 200, height: 100 }
  const text = { x: 50, width: 15, height: 40 }
  const name = (x: number, y: number) => ({ x, y, width: 60, height: 20 })

  it('is the top, or below the names that are there', () => {
    expect(getFreeTop(text, [name(80, 10)], plot)).toBe(10)
    expect(getFreeTop(text, [name(40, 15)], plot)).toBe(35)
  })

  it('stays at the top when nothing is free', () => {
    expect(getFreeTop(text, [name(40, 90), name(40, 45)], plot)).toBe(10)
  })
})
