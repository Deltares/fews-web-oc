import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { splitName } from './legend'
import { addPreviousRun } from './previousRunSeries'

const line = (id: string, options: Partial<ChartSeries> = {}): ChartSeries => ({
  id,
  dataResources: [id],
  name: `Flow ${id} [1]`,
  type: 'line',
  options: { x: { key: 'x', axisIndex: 0 }, y: { key: 'y', axisIndex: 0 } },
  unit: '',
  style: { stroke: 'red', 'stroke-width': '2.4' },
  visibleInLegend: true,
  visibleInPlot: true,
  visibleInTable: true,
  thresholds: [],
  taskRunId: 'run-2',
  ...options,
})
const added = {
  key: 'previous',
  taskRunId: 'run-1',
  currentName: 'Flow a [1] · T0 26 Dec, 09:00',
  previousName: 'Flow a · Previous run, T0 25 Dec, 09:00',
}

describe('addPreviousRun', () => {
  it('adds a dashed line after the others', () => {
    const item = line('a')
    const chart = { id: 'chart', title: '', series: [item, line('b')] }
    const { series } = addPreviousRun(chart, { ...added, item })
    expect(series.map(({ name }) => name)).toEqual([
      added.currentName,
      'Flow b [1]',
      added.previousName,
    ])
    expect(series[2]).toMatchObject({
      dataResources: ['previous'],
      taskRunId: 'run-1',
      style: {
        stroke: 'red',
        'stroke-width': '1.6',
        'stroke-dasharray': '5 4',
      },
      thresholds: undefined,
      visibleInTable: false,
      isPreviousRun: true,
    })
    expect(chart.series[0].name).toBe('Flow a [1]')
  })

  it('is another line than those of the picked runs', () => {
    const run = {
      runLabel: '26 Dec, 09:00',
      runLine: { text: '[1]', line: 'a' },
    }
    const item = line('a', run)
    const chart = { id: 'chart', title: '', series: [item] }
    const { series } = addPreviousRun(chart, { ...added, item: line('a') })
    // The T0 of the picked run is in its label already
    expect(series[0].name).toBe('Flow a [1]')
    expect(series[1]).toMatchObject({
      name: added.previousName,
      runLabel: undefined,
      runLine: undefined,
      style: { 'stroke-dasharray': '10 3 2 3 2 3' },
    })
  })

  it('has other dashes than a series that is dashed already', () => {
    const item = line('a', { style: {} })
    const dashed = line('b', { style: { 'stroke-dasharray': '5 5' } })
    const chart = { id: 'chart', title: '', series: [item, dashed] }
    const { series } = addPreviousRun(chart, { ...added, item })
    expect(series[2].style).toEqual({
      'stroke-width': '1',
      'stroke-dasharray': '12 4',
    })
  })

  it('keeps the style of bars, which are drawn as an outline', () => {
    const style = { fill: 'blue' }
    const item = line('a', { type: 'bar', style })
    const chart = { id: 'chart', title: '', series: [item] }
    const { series } = addPreviousRun(chart, { ...added, item })
    expect(series[1]).toMatchObject({ type: 'bar', taskRunId: 'run-1' })
    expect(series[1].style).toEqual(style)
  })

  it('leaves a chart without the series as it is', () => {
    const chart = { id: 'chart', title: '', series: [line('b')] }
    expect(addPreviousRun(chart, { ...added, item: line('a') })).toBe(chart)
  })

  it('has names of which the run stays visible', () => {
    expect(splitName(added.previousName)).toEqual({
      start: 'Flow a',
      end: '· Previous run, T0 25 Dec, 09:00',
    })
  })
})
