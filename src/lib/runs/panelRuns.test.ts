import { describe, expect, it } from 'vite-plus/test'

import type { TaskRun } from '@/lib/taskruns'
import { getPanelRuns, searchRuns } from './panelRuns'

const run = (taskRunId: string, dispatched: number, isCurrent = false) =>
  ({ taskRunId, dispatchTimestamp: dispatched, isCurrent }) as TaskRun

const ids = (runs: TaskRun[]) => runs.map((item) => item.taskRunId)

describe('the runs of the panel', () => {
  it('puts all picks in one group, newest first, and each run once', () => {
    const listed = [
      run('old', 1),
      run('now', 4, true),
      run('mid', 2),
      run('new', 3),
    ]
    const outside = run('outside', 0)
    const runs = getPanelRuns(listed, [outside, listed[2]])
    expect(ids(runs.current)).toEqual(['now'])
    expect(ids(runs.picked)).toEqual(['mid', 'outside'])
    expect(ids(runs.older)).toEqual(['new', 'old'])
  })

  it('keeps a picked current run with the picks', () => {
    const now = run('now', 4, true)
    const runs = getPanelRuns([now], [now])
    expect(ids(runs.current)).toEqual([])
    expect(ids(runs.picked)).toEqual(['now'])
  })
})

describe('searching runs', () => {
  const texts = [
    'Coast surge, T0 28 Dec, 00:00',
    'Rain model, T0 27 Dec, 12:00',
  ]
  const search = (query: string) =>
    searchRuns(texts, query, (text) => [text, undefined])

  it('takes the runs with every word, in any order and case', () => {
    expect(search('28 coast')).toEqual([texts[0]])
    expect(search('DEC')).toEqual(texts)
    expect(search('coast rain')).toEqual([])
  })

  it('takes all runs for an empty query', () => {
    expect(search('  ')).toEqual(texts)
  })
})
