import type { TimeSeriesDisplaySubplot } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import { getSeriesUnit } from '@/lib/series/seriesHeaderName'
import type { Series } from '@/lib/timeseries/timeSeries'
import { findMarkSource, getMarkUnit } from './chartMarks'

const item = (request: string, lineStyle = 'solid') => ({
  request,
  legend: request,
  type: 'line',
  lineStyle,
})
const config = timeSeriesDisplayToChartConfig({
  items: [item('a'), item('b', 'bar'), item('c')],
} as TimeSeriesDisplaySubplot)
const series = {
  a: { header: { unit: 'm' } },
  b: { header: { unit: 'mm' } },
  'c[0]': { header: { unit: 'NTU' }, ensemble: { requestKey: 'c' } },
  'c[1]': { header: { unit: 'NTU' }, ensemble: { requestKey: 'c' } },
} as unknown as Record<string, Series>
const find = (id: string) => findMarkSource(id, config, series)

describe('findMarkSource', () => {
  it('finds the series of a mark', () => {
    expect(find('0:a:0')).toEqual({
      item: config.series[0],
      resources: [series.a],
      isLine: true,
    })
    expect(find('1:b')).toMatchObject({
      item: config.series[1],
      isLine: false,
    })
    expect(find('5:unknown:0')).toBeUndefined()
  })

  it('finds the series of a layer of stacked bars', () => {
    const id = `bars::layer:${encodeURIComponent('1:b')}`
    expect(find(id)?.resources).toEqual([series.b])
  })

  it('has all members of an ensemble', () => {
    expect(find('2:c')?.resources).toHaveLength(2)
  })
})

describe('getMarkUnit', () => {
  it('has the unit of the loaded series, as the display has none', () => {
    expect(config.series[0].unit).toBe('')
    expect(
      ['0:a:0', '1:b', '2:c', 'x'].map((id) => getMarkUnit(find(id))),
    ).toEqual(['m', 'mm', 'NTU', ''])
  })

  it('is the same as in the table for an area between two series', () => {
    const area = { ...config.series[0], dataResources: ['a', 'b'] }
    const areaConfig = { ...config, series: [area] }
    const { a, b } = series
    for (const [loaded, unit] of [
      [{ a, b }, 'm'],
      [{ b }, 'mm'],
      [{}, ''],
    ] as const) {
      const source = findMarkSource('0:a', areaConfig, loaded)
      expect(getMarkUnit(source)).toBe(unit)
      expect(getSeriesUnit(area, loaded)).toBe(unit)
    }
  })

  it('prefers the configured unit, and knows the dash for no unit', () => {
    const unit = (configured: string, loaded?: string) =>
      getMarkUnit({
        item: { ...config.series[0], unit: configured },
        resources: [{ header: { unit: loaded } } as Series],
        isLine: true,
      })
    expect(unit('cm', 'm')).toBe('cm')
    expect(unit('-', 'm')).toBe('m')
    expect(unit('', ' - ')).toBe('')
    expect(unit('')).toBe('')
  })
})
