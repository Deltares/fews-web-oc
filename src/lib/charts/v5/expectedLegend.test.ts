import { describe, expect, it } from 'vite-plus/test'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getExpectedLegend, hasSeries } from './expectedLegend'

const series = (name: string, more: Partial<ChartSeries> = {}) =>
  ({
    id: name,
    name,
    type: 'line',
    unit: '',
    dataResources: [name],
    options: { x: { key: 'x' }, y: { key: 'y', axisIndex: 0 } },
    style: {},
    ...more,
  }) as ChartSeries

const chart = (items: ChartSeries[], more: Partial<ChartConfig> = {}) =>
  ({ id: 'chart', title: '', series: items, ...more }) as ChartConfig

const namesOf = (config: ChartConfig) => {
  const { title, items } = getExpectedLegend(config)
  return { title, names: items.map(({ shortName }) => shortName) }
}

describe('getExpectedLegend', () => {
  it('has the title and the names that the series will have', () => {
    expect(
      namesOf(chart([series('Level Weir North'), series('Level Weir South')])),
    ).toEqual({ title: 'Level Weir', names: ['North', 'South'] })
  })

  it('leaves out what is not in the legend of a plot', () => {
    expect(
      namesOf(
        chart([
          series('Level'),
          series('Not listed', { visibleInLegend: false }),
          series('Not drawn', { visibleInPlot: false }),
          series('Only listed', { type: 'dummy' }),
          series('Without values', { dataResources: [] }),
          series(' '),
        ]),
      ).names,
    ).toEqual(['Level'])
  })

  it('has one entry for series of one name', () => {
    const { items } = getExpectedLegend(
      chart([series('Level', { id: 'a' }), series('Level', { id: 'b' })]),
    )
    expect(items.map(({ markIds }) => markIds)).toEqual([['0:a', '1:b']])
  })

  it('has no shared title for series on different axes', () => {
    const right = { x: { key: 'x' }, y: { key: 'y', axisIndex: 1 } }
    const config = chart(
      [
        series('Weir Level'),
        series('Weir Discharge', { options: right as ChartSeries['options'] }),
      ],
      {
        yAxis: [
          { kind: 'value', position: 'left' },
          { kind: 'value', position: 'right' },
        ],
      },
    )
    expect(getExpectedLegend(config).title).toBeUndefined()
  })
})

describe('hasSeries', () => {
  const item = series('flow')

  it.each([
    ['a series', 'flow', true],
    ['a member of an ensemble', 'flow[ens:1]', true],
    ['a place in a grid', 'flow[0]', true],
    ['another one with a longer name', 'flow-2', false],
  ])('knows %s', (_, id, expected) => {
    expect(hasSeries(item, { [id]: {} as Series })).toBe(expected)
  })

  it('needs both series of an area between them', () => {
    const area = series('range', { type: 'area', dataResources: ['a', 'b'] })
    const one = {} as Series
    expect(hasSeries(area, { a: one })).toBe(false)
    expect(hasSeries(area, { a: one, b: one })).toBe(true)
  })
})
