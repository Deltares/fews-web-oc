import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import {
  getFreeTop,
  getLineEnds,
  placeEndLabels,
  type LineEnd,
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
      { text: '[1]', time: 3, value: 7, color: 'red' },
    ])
    // Without the forecast the number is at the end of the hindcast
    expect(
      getLineEnds(config, resources, always, (_, index) => index === 0),
    ).toMatchObject([{ time: 2, value: 6 }])
  })

  it('is the last value in view, not a missing one', () => {
    const resources = { a: toSeries([1, 5], [2, 6], [3, null], [4, 8]) }
    const config = chart(line('a', run))
    const getTime = (end: number) =>
      getLineEnds(config, resources, [0, end], never).map(({ time }) => time)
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
  const end = (text: string, time: number, value: number): LineEnd => ({
    id: text,
    text,
    yScale: 'y0',
    time,
    value,
    color: undefined,
  })
  const options = {
    project: ({ time, value }: LineEnd) => ({ x: time, y: value }),
    measure: () => 16,
    plot: { x: 0, y: 0, width: 200, height: 100 },
  }

  it('is right of the end, or above it at the edge of the plot', () => {
    const labels = placeEndLabels(
      [end('a', 50, 50), end('b', 200, 50)],
      options,
    )
    expect(labels).toMatchObject([
      { text: 'b', anchor: 'end', dx: -2, dy: -10 },
      { text: 'a', anchor: 'start', dx: 4, dy: 0 },
    ])
  })

  it('puts labels at one place below each other, inside the plot', () => {
    const ends = [end('a', 50, 98), end('b', 52, 97), end('c', 54, 99)]
    const labels = placeEndLabels(ends, options)
    const places = labels.map(({ value, dy }) => value + dy)
    expect(places).toEqual([65, 79, 93])
    expect(labels.map(({ text }) => text)).toEqual(['b', 'a', 'c'])
  })

  it('keeps off what lies on the plot, when there is room', () => {
    const covers = [{ x: 150, y: 0, width: 50, height: 20 }]
    const getPlace = (time: number) => {
      const [{ value, dy }] = placeEndLabels([end('a', time, 10)], {
        ...options,
        covers,
      })
      return value + dy
    }
    expect(getPlace(200)).toBe(27)
    expect(getPlace(50)).toBe(10)
  })

  it('goes around the name of a level, to a free side of it', () => {
    const names = [{ x: 40, y: 40, width: 60, height: 20 }]
    const getPlaces = (...ends: LineEnd[]) =>
      placeEndLabels(ends, { ...options, names }).map(
        ({ value, dy }) => value + dy,
      )
    expect(getPlaces(end('a', 50, 47))).toEqual([33])
    expect(getPlaces(end('a', 50, 55))).toEqual([67])
    expect(getPlaces(end('a', 50, 47), end('b', 50, 30))).toEqual([30, 67])
    // The other labels make room, in the same order
    expect(
      getPlaces(end('a', 50, 33), end('b', 50, 47), end('c', 50, 61)),
    ).toEqual([19, 33, 67])
  })

  it('has no label for an end above or below the plot', () => {
    expect(placeEndLabels([end('a', 50, -5)], options)).toEqual([])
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
