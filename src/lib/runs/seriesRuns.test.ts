import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { DisplayRun } from './displayRuns'
import { getSeriesRuns } from './seriesRuns'

const OLD = new Date('2026-12-28T00:00:00Z')
const NEW = new Date('2026-12-28T12:00:00Z')

const item = (name: string, taskRunId?: string, isPreviousRun = false) =>
  ({ dataResources: [name], name, taskRunId, isPreviousRun }) as ChartSeries
const run = (key: string, t0: Date, index?: number, taskRunId?: string) =>
  ({ key, t0, index, taskRunId }) as DisplayRun

describe('getSeriesRuns', () => {
  const runs = [run('a', OLD, 1, 'a'), run(`1:${NEW.getTime()}`, NEW, 1)]
  const getKeys = (series: ChartSeries[], t0s: Record<string, Date>) =>
    getSeriesRuns(
      series,
      ({ dataResources: [id] }) =>
        ({ header: { forecastDate: t0s[id] } }) as Series,
      runs,
      'Example: [1]',
    ).map((found) => found?.run?.key)

  it('has the newer run for values of that run, also without a task run id', () => {
    const series = [item('Level [1]', 'a'), item('Rain [1]')]
    expect(getKeys(series, { 'Level [1]': NEW, 'Rain [1]': NEW })).toEqual([
      runs[1].key,
      runs[1].key,
    ])
    expect(getKeys(series, { 'Level [1]': OLD, 'Rain [1]': NEW })).toEqual([
      'a',
      runs[1].key,
    ])
  })

  it('keeps the run of a previous run, and has none for measurements', () => {
    const series = [
      item('Level [1]', 'a'),
      item('Previous [1]', 'a', true),
      item('Measured'),
    ]
    expect(getKeys(series, { 'Previous [1]': NEW, Measured: NEW })).toEqual([
      'a',
      'a',
      undefined,
    ])
  })
})
