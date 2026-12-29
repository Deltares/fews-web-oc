import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import {
  getFreeTop,
  getLineEnds,
  placeEndLabels,
  type Box,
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

describe('getLineEnds', () => {
  const run = { text: '[1]', line: '0:0' }

  it('has one end for a hindcast and its forecast, the last', () => {
    const resources = {
      hindcast: toSeries([1, 5], [2, 6]),
      forecast: toSeries([2, 6], [3, 7]),
    }
    const config = chart(line('forecast', run), line('hindcast', run))
    expect(getLineEnds(config, resources, always, never)).toMatchObject([
      {
        text: '[1]',
        points: [{ time: 2 }, { time: 3, value: 7 }],
        color: 'red',
      },
    ])
    // Without the forecast the number is at the end of the hindcast
    expect(
      getLineEnds(config, resources, always, (_, index) => index === 0),
    ).toMatchObject([{ points: [{ time: 1 }, { time: 2, value: 6 }] }])
  })

  it('is the last value in view, not a missing one', () => {
    const resources = { a: toSeries([1, 5], [2, 6], [3, null], [4, 8]) }
    const config = chart(line('a', run))
    const getTime = (end: number) =>
      getLineEnds(config, resources, [0, end], never).map(
        ({ points }) => points.at(-1)!.time,
      )
    expect(getTime(4)).toEqual([4])
    expect(getTime(3)).toEqual([2])
    expect(getTime(0)).toEqual([])
  })

  it('leaves out bars, series without a run and what is not in the plot', () => {
    const resources = { a: toSeries([1, 5]) }
    for (const item of [
      line('a', undefined),
      line('a', run, { type: 'bar' }),
      line('a', run, { visibleInPlot: false }),
    ])
      expect(getLineEnds(chart(item), resources, always, never)).toEqual([])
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
  const place = (ends: LineEnd[], obstacles: Box[] = []) =>
    Object.fromEntries(
      placeEndLabels(ends, { ...options, obstacles }).map(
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
    expect(a.x).toBe(54)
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
