import { describe, expect, it } from 'vitest'
import type {
  TimeSeriesDisplaySubplotItem,
  TimeSeriesThreshold,
} from '@deltares/fews-pi-requests'
import {
  getThresholdLegendGroup,
  getThresholdLegendGroupLabel,
  getThresholdLinesFromItem,
  isUniqueThreshold,
  joinThresholdHeader,
} from '@/lib/charts/thresholds'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ThresholdLine } from '@/lib/charts/types/ThresholdLine'

const config: ChartConfig = {
  id: 'subplot',
  title: '',
  series: [],
  yAxis: [
    { kind: 'value', position: 'left' },
    { kind: 'value', position: 'right' },
  ],
}

function createItem(
  thresholdAxis: TimeSeriesDisplaySubplotItem['thresholdAxis'],
): TimeSeriesDisplaySubplotItem {
  return {
    request: 'observation',
    type: 'line',
    lineStyle: 'solid',
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    yAxis: { axisPosition: 'left' },
    thresholdAxis,
    thresholds: [{ value: 3.2, label: 'Alarm', color: '#c00' }],
  }
}

function createThreshold(
  id: string,
  yAxisIndex = 0,
  groupId = 'Thresholds',
): ThresholdLine {
  return {
    id,
    x1: new Date(0),
    x2: new Date(1),
    value: 3.2,
    description: 'Alarm',
    yAxisIndex,
    color: '#c00',
    groupId,
    groupName: groupId === 'Thresholds' ? 'Thresholds' : 'Alarms',
  }
}

describe('display threshold derivation', () => {
  it.each([
    ['left', [0]],
    ['right', [1]],
    ['both', [0, 1]],
    ['none', []],
  ] as const)('honours thresholdAxis=%s', (thresholdAxis, axisIndices) => {
    expect(
      getThresholdLinesFromItem(createItem(thresholdAxis), config).map(
        ({ yAxisIndex }) => yAxisIndex,
      ),
    ).toEqual(axisIndices)
  })

  it('uses the series axis when thresholdAxis is unspecified', () => {
    const item = createItem(undefined)
    item.yAxis = { axisPosition: 'right' }
    expect(
      getThresholdLinesFromItem(item, config).map(
        ({ yAxisIndex }) => yAxisIndex,
      ),
    ).toEqual([1])
  })

  it('joins a matching PI threshold to its group without replacing display styling', () => {
    const threshold = createThreshold('config-threshold')
    const header: TimeSeriesThreshold = {
      id: 'pi-threshold',
      value: '3.2',
      label: 'Alarm',
      groupId: 'water-level',
      groupName: 'Water level thresholds',
    }

    expect(joinThresholdHeader(threshold, [header])).toMatchObject({
      id: 'pi-threshold',
      value: 3.2,
      description: 'Alarm',
      color: '#c00',
      groupId: 'water-level',
      groupName: 'Water level thresholds',
    })
  })

  it('keeps unmatched thresholds in the default group', () => {
    const threshold = createThreshold('config-threshold')

    expect(joinThresholdHeader(threshold, [])).toEqual(threshold)
    expect(getThresholdLegendGroup(threshold)).toBe('Thresholds')
  })

  it('uses distinct axes when deduplicating shared thresholds', () => {
    const left = createThreshold('left', 0)
    const right = createThreshold('right', 1)

    expect(isUniqueThreshold(left, 0, [left, right])).toBe(true)
    expect(isUniqueThreshold(left, 1, [left, left])).toBe(false)
  })

  it('keeps the threshold group id stable and displays its group name', () => {
    const group = getThresholdLegendGroup({
      ...createThreshold('threshold', 0, 'water:level'),
      groupName: 'Water level thresholds',
    })

    expect(group).toContain(encodeURIComponent('water:level'))
    expect(getThresholdLegendGroupLabel(group)).toBe('Water level thresholds')
  })
})
