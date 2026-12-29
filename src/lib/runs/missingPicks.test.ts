import { expect, test } from 'vite-plus/test'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { TaskRun } from '@/lib/taskruns'
import { getMissingPicks } from './missingPicks'

const run = (taskRunId: string) => ({ taskRunId }) as TaskRun
const configOf = (pickedTaskRunIds: string[], ids: (string | undefined)[]) =>
  ({
    pickedTaskRunIds,
    subplots: [{ series: ids.map((taskRunId) => ({ taskRunId })) }],
  }) as unknown as DisplayConfig

test('names the picks that are not known, once FEWS has answered', () => {
  const unknown = (['loading', 'failed', 'retrying', 'gone'] as const).map(
    (state) => ({ taskRunId: state, state }),
  )
  expect(getMissingPicks(undefined, { known: [], unknown })).toEqual([
    { taskRunId: 'failed', reason: 'failed' },
    { taskRunId: 'retrying', reason: 'failed' },
    { taskRunId: 'gone', reason: 'gone' },
  ])
})

test('says of a pick that the display has no data of it', () => {
  const picks = { known: [run('a'), run('b')], unknown: [] }
  const missing = (config: DisplayConfig) =>
    getMissingPicks(config, picks).map(({ taskRunId }) => taskRunId)
  expect(missing(configOf(['a', 'b'], ['now', 'a']))).toEqual(['b'])
  // Not asked for yet, or FEWS does not tell which runs the series are of
  expect(missing(configOf(['a'], ['now', 'a']))).toEqual([])
  expect(missing(configOf(['a', 'b'], [undefined]))).toEqual([])
})
