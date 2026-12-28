import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import type { TimeSeriesThreshold } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { shallowRef } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { findLegendLevels, useThresholds } from './useThresholds'

const createConfig = (values: number[], keys = ['s0']) =>
  ({
    id: 'chart',
    title: '',
    yAxis: [{ kind: 'value' }],
    series: keys.map((id) => ({
      id,
      dataResources: [id],
      type: 'line',
      options: { y: { key: 'y', axisIndex: 0 } },
      thresholds: values.map((value) => ({ value, description: `L${value}` })),
    })),
  }) as unknown as ChartConfig

/** The groups of the levels, e.g. `{ 1: 'ab' }` for level 1 in groups a and b */
function createSeries(groups: Record<number, string>) {
  const series = new Series(new SeriesUrlRequest('test', '/level'))
  series.header.thresholds = Object.entries(groups).flatMap(
    ([value, ids]): TimeSeriesThreshold[] =>
      [...ids].map((groupId) => ({
        value,
        name: `L${value}`,
        groupId,
        groupName: `Group ${groupId}`,
      })),
  )
  return series
}

function setup(values: number[], keys?: string[]) {
  const config = shallowRef(createConfig(values, keys))
  const series = shallowRef<Record<string, Series>>({})
  const pendingKeys = shallowRef(keys ?? ['s0'])
  const thresholds = useThresholds({
    config: () => config.value,
    series: () => series.value,
    pendingKeys: () => pendingKeys.value,
    enabled: () => true,
  })
  const entry = { id: 'group:weboc%3Athresholds', children: [], symbol: {} }
  const getItems = () =>
    thresholds.getLegendItems([entry as unknown as LegendEntry], 'Thresholds')
  const toggle = (id: string, hide: boolean) =>
    thresholds.setHidden(findLegendLevels(getItems(), id)!, hide)
  const getItem = (name: string) =>
    getItems().find((item) => item.name === name)!
  return {
    config,
    series,
    pendingKeys,
    thresholds,
    getItems,
    getItem,
    toggle,
    load(groups: Record<number, string>, key = 's0') {
      series.value = { ...series.value, [key]: createSeries(groups) }
      pendingKeys.value = pendingKeys.value.filter((other) => other !== key)
    },
    names: () =>
      getItems().map(({ name, hidden }) => (hidden ? `(${name})` : name)),
    hiddenValues: () =>
      thresholds.levels.value
        .filter(({ id }) => thresholds.hiddenIds.value.has(id))
        .map(({ value }) => value),
  }
}

describe('useThresholds', () => {
  it('has one entry with the name of a single group as heading', () => {
    const chart = setup([1, 2])
    expect(chart.names()).toEqual(['Thresholds'])
    const ids = chart.getItems()[0].levels?.map(({ id }) => id)
    chart.load({ 1: 'a', 2: 'a' })
    const [item, ...others] = chart.getItems()
    expect(others).toEqual([])
    expect(item.name).toBe('Thresholds')
    expect(item.levelsHeading).toBe('Group a')
    expect(item.levels?.map(({ id }) => id)).toEqual(ids)
  })

  it('has no heading when some levels are not in the group', () => {
    const chart = setup([1, 2])
    chart.load({ 1: 'a' })
    expect(chart.names()).toEqual(['Thresholds'])
    expect(chart.getItems()[0].levelsHeading).toBeUndefined()
  })

  it('has an entry per group, and one for those without', () => {
    const chart = setup([1, 2, 3])
    chart.load({ 1: 'a', 2: 'b' })
    expect(chart.names()).toEqual(['Group a', 'Group b', 'Thresholds'])
    chart.toggle(chart.getItem('Group b').id, true)
    expect(chart.hiddenValues()).toEqual([2])
    expect(chart.names()).toEqual(['Group a', '(Group b)', 'Thresholds'])
  })

  it('works with a webservice that has no thresholds in the header', () => {
    const chart = setup([1])
    chart.series.value = {
      s0: new Series(new SeriesUrlRequest('test', '/level')),
    }
    chart.pendingKeys.value = []
    expect(chart.names()).toEqual(['Thresholds'])
  })

  it('shows a level as long as one of its groups is visible', () => {
    const chart = setup([1, 2, 3])
    chart.load({ 1: 'a', 2: 'ab', 3: 'b' })
    chart.toggle(chart.getItem('Group a').id, true)
    expect(chart.hiddenValues()).toEqual([1])
    // The row of the level in one group says nothing about the other
    const rows = chart.getItems().map(({ levels }) => levels!)
    expect(rows[0].map(({ hidden }) => hidden)).toEqual([true, true])
    expect(rows[1].map(({ hidden }) => hidden)).toEqual([false, false])
    expect(new Set(rows.flat().map(({ id }) => id)).size).toBe(4)

    chart.toggle(chart.getItem('Group b').id, true)
    expect(chart.hiddenValues()).toEqual([1, 2, 3])
    chart.toggle(chart.getItem('Group b').id, false)
    expect(chart.hiddenValues()).toEqual([1])
    expect(chart.names()).toEqual(['(Group a)', 'Group b'])
  })

  it('keeps what is hidden when the groups arrive', () => {
    const chart = setup([1, 2])
    chart.toggle(chart.getItems()[0].id, true)
    chart.load({ 1: 'a', 2: 'ab' })
    expect(chart.hiddenValues()).toEqual([1, 2])
    expect(chart.names()).toEqual(['(Group a)', '(Group b)'])
    chart.toggle(chart.getItem('Group b').id, false)
    expect(chart.hiddenValues()).toEqual([1])
    // The entry of the other group stays as it was
    expect(chart.getItem('Group a').hidden).toBe(true)
  })

  it('changes the entries once, when all series are loaded', () => {
    const chart = setup([1, 2], ['s0', 's1'])
    chart.load({ 1: 'a', 2: 'b' })
    expect(chart.names()).toEqual(['Thresholds'])
    chart.load({ 1: 'c' }, 's1')
    expect(chart.names()).toEqual(['Group a', 'Group c', 'Group b'])
  })

  it('keeps the groups and what is hidden during a refresh', () => {
    const chart = setup([1, 2])
    chart.load({ 1: 'a', 2: 'b' })
    chart.toggle(chart.getItem('Group a').id, true)
    const expected = ['(Group a)', 'Group b']
    expect(chart.names()).toEqual(expected)

    // New data while the old is shown
    chart.pendingKeys.value = ['s0']
    expect(chart.names()).toEqual(expected)
    chart.load({ 1: 'a', 2: 'b' })
    expect(chart.names()).toEqual(expected)

    // Another request for the same display, so without data for a moment
    chart.pendingKeys.value = ['s0']
    chart.series.value = {}
    expect(chart.names()).toEqual(expected)
    expect(chart.hiddenValues()).toEqual([1])
  })

  it('shows the levels of another display', () => {
    const chart = setup([1, 2])
    chart.thresholds.hideAll()
    expect(chart.hiddenValues()).toEqual([1, 2])
    chart.config.value = createConfig([1, 3])
    expect(chart.hiddenValues()).toEqual([])
  })
})
