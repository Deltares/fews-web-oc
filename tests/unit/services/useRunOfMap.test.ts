import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it } from 'vite-plus/test'
import { ref } from 'vue'
import type { TaskRun } from '@/lib/taskruns'
import { useRunOfMap } from '@/services/useRunOfMap'
import { useTaskRunsStore } from '@/stores/taskRuns'

const run = (taskRunId: string, layerIds?: string[]) =>
  ({ taskRunId, workflowId: 'coastal', layerIds }) as TaskRun

beforeEach(() => setActivePinia(createPinia()))

function setup(...runs: TaskRun[]) {
  const store = useTaskRunsStore()
  runs.forEach((item) => store.toggleTaskRun(item))
  const chosen = ref<string>()
  const layer = ref('rain')
  return { store, chosen, layer, ...useRunOfMap(chosen, layer) }
}

it('shows the current run where the run has no picture, and goes back', () => {
  const { chosen, layer, shownId, missingRun } = setup(run('a', ['rain']))
  expect(shownId.value).toBeUndefined()
  expect(missingRun.value).toBeUndefined()

  chosen.value = 'a'
  expect(shownId.value).toBe('a')
  layer.value = 'waves'
  expect(shownId.value).toBeUndefined()
  expect(missingRun.value).toMatchObject({
    reason: 'noPicture',
    run: { taskRunId: 'a' },
  })
  expect(chosen.value).toBe('a')
  layer.value = 'rain'
  expect(shownId.value).toBe('a')
})

it('takes it from the answer when FEWS does not tell the layers', () => {
  const { chosen, layer, shownId, noteAnswer } = setup(run('a'))
  chosen.value = 'a'
  noteAnswer({
    layerName: 'rain',
    taskRunId: 'a',
    layer: { name: 'rain', times: ['2026-12-25T00:00:00Z'] } as never,
  })
  expect(shownId.value).toBe('a')
  noteAnswer({
    layerName: 'rain',
    taskRunId: 'a',
    layer: { name: 'rain', completelyMissing: true } as never,
  })
  expect(shownId.value).toBeUndefined()
  // Only for that layer, and not for the current run
  layer.value = 'waves'
  expect(shownId.value).toBe('a')
  noteAnswer({ layerName: 'waves', layer: { name: 'waves' } as never })
  expect(shownId.value).toBe('a')
  // Asked for again when it is chosen again
  layer.value = 'rain'
  chosen.value = undefined
  chosen.value = 'a'
  expect(shownId.value).toBe('a')
})

it('never asks for a run that is not known (any more)', () => {
  const { store, chosen, shownId, missingRun } = setup()
  store.pickByIds(['a'], 'a')
  chosen.value = 'a'
  for (const state of ['loading', 'failed', 'gone'] as const) {
    store.setPickState(['a'], state)
    expect(shownId.value).toBeUndefined()
    expect(missingRun.value).toEqual({ reason: state })
  }
  // The map still shows the current run, and says so
  store.setPickState(['a'], 'retrying')
  expect(missingRun.value).toEqual({ reason: 'failed' })
  store.renewTaskRuns([run('a')])
  expect(shownId.value).toBe('a')
})
