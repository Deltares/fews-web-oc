import { describe, expect, it } from 'vite-plus/test'
import { getMatchingIndexedString } from '@/lib/charts/tags'
import { getLegendRunIndexes, getRunIndex } from './displayRuns'
import { findLegendLine, findRunIndex, getLegendLineIndex } from './runIndex'

const LEGEND = 'Model: [1] 24-12-2026 00:00\nModel: [2] 23-12-2026 12:00'

describe('run index', () => {
  it('reads the index of a legend line', () => {
    expect(getLegendLineIndex('Model: [2] 23-12-2026')).toBe(2)
    expect(getLegendLineIndex('Model')).toBeUndefined()
    // The name of the model has a number of its own
    expect(getLegendLineIndex('M [3]: [1] 24-12-2026')).toBe(1)
    // A line of the run line starts with its index
    expect(getLegendLineIndex('[2] M [3] · T0 24 Dec 2026')).toBe(2)
    expect([...getLegendRunIndexes('M [7]: [2] x\nB: [1]')]).toEqual([2, 1])
  })

  it('finds the line of a model with a number in its name', () => {
    const legend = 'M [3]: [1] 24-12-2026\nM [3]: [2] 23-12-2026'
    expect(findLegendLine('Level [1] Forecast', legend)).toBe(
      'M [3]: [1] 24-12-2026',
    )
    expect(findLegendLine('Level [2] Forecast', legend)).toBe(
      'M [3]: [2] 23-12-2026',
    )
    // The number of the model is not a run index
    expect(findLegendLine('Gauge [3] observed', legend)).toBeUndefined()
  })

  it('takes the last number of a name that the legend has a line for', () => {
    const indexes = getLegendRunIndexes(LEGEND)
    expect(findRunIndex('Gauge [2] level [1] Forecast', indexes)).toBe(1)
    expect(findRunIndex('Gauge [7] level [2] Forecast', indexes)).toBe(2)
    expect(findRunIndex('Gauge [7] observed', indexes)).toBeUndefined()
  })

  it('gives the tooltip the line of the run that the run line shows', () => {
    const indexes = getLegendRunIndexes(LEGEND)
    for (const name of [
      'Level [1] Forecast',
      'Gauge [2] level [1] Forecast',
      'Gauge [7] level [2] Forecast',
      'Gauge [7] observed',
      'Level observed',
    ]) {
      const index = getRunIndex({ name }, indexes)
      const line = findLegendLine(name, LEGEND)
      expect(line === undefined ? undefined : getLegendLineIndex(line)).toBe(
        index,
      )
      // What the legends of the charts call
      expect(getMatchingIndexedString(name, LEGEND)).toBe(line)
    }
    expect(findLegendLine('Gauge [2] level [1] Forecast', LEGEND)).toBe(
      'Model: [1] 24-12-2026 00:00',
    )
    expect(findLegendLine('Level [1]', undefined)).toBeUndefined()
  })
})
