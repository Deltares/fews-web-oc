import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { ref } from 'vue'
import {
  loadUnknownPicks,
  retryUnknownPicks,
  useFilterAfterPicks,
} from '@/services/usePickedRuns'
import { useTaskRunsStore } from '@/stores/taskRuns'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.test/rest' },
}))

const getTaskRuns = vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
const getScenarios = vi.spyOn(
  PiWebserviceProvider.prototype,
  'getWhatIfScenarios',
)

const toRun = (id: string, options = {}) => ({
  id,
  current: false,
  status: 'approved',
  workflowId: 'coastal',
  time0: '2026-12-25T00:00:00Z',
  topologyAssociations: { layerIds: ['rain'] },
  ...options,
})
const answer = (...runs: object[]) =>
  getTaskRuns.mockResolvedValue({ taskRuns: runs } as never)
const states = () =>
  useTaskRunsStore().unknownPicks.map((pick) => [pick.taskRunId, pick.state])

beforeEach(() => {
  setActivePinia(createPinia())
  getTaskRuns.mockReset()
  getScenarios.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.useRealTimers())

it('asks for all runs in one request, and says which are gone', async () => {
  const store = useTaskRunsStore()
  store.pickByIds(['a', 'b', 'gone'], 'b')
  expect(store.isLoadingPicks).toBe(true)
  expect(store.selectedTaskRunIds).toEqual([])

  answer(toRun('a'), toRun('b'), toRun('another'))
  await loadUnknownPicks()
  expect(getTaskRuns).toHaveBeenCalledTimes(1)
  expect(getTaskRuns.mock.calls[0][0]).toMatchObject({
    taskRunIds: ['a', 'b', 'gone'],
  })
  expect(store.selectedTaskRunIds.toSorted()).toEqual(['a', 'b'])
  expect(states()).toEqual([['gone', 'gone']])
  // Still a pick, that is counted and in the address
  expect(store.pickedIds).toEqual(['a', 'b', 'gone'])
  expect(store.getTaskRunById('a')?.layerIds).toEqual(['rain'])
  // Asked for once
  await loadUnknownPicks()
  expect(getTaskRuns).toHaveBeenCalledTimes(1)
})

it('does not call a run gone when the request fails, and tries again', async () => {
  const store = useTaskRunsStore()
  store.pickByIds(['a'], undefined)
  getTaskRuns.mockRejectedValueOnce(new Error('offline'))
  await loadUnknownPicks()
  expect(states()).toEqual([['a', 'failed']])

  answer(toRun('a'))
  await retryUnknownPicks()
  expect(states()).toEqual([])
  expect(store.selectedTaskRunIds).toEqual(['a'])
})

it('does not wait for ever', async () => {
  vi.useFakeTimers()
  const store = useTaskRunsStore()
  store.pickByIds(['a'], undefined)
  getTaskRuns.mockReturnValue(new Promise(() => {}) as never)
  const loading = loadUnknownPicks()
  await vi.advanceTimersByTimeAsync(20_000)
  await loading
  expect(states()).toEqual([['a', 'failed']])
})

it('does not call a run gone that has a status it does not know', async () => {
  answer(toRun('a', { status: 'new' }))
  useTaskRunsStore().pickByIds(['a'], undefined)
  await loadUnknownPicks()
  expect(states()).toEqual([['a', 'failed']])
})

it('ignores an answer for a run that is not picked any more', async () => {
  const store = useTaskRunsStore()
  let respond!: (value: unknown) => void
  getTaskRuns.mockReturnValue(
    new Promise((resolve) => (respond = resolve)) as never,
  )
  store.pickByIds(['a', 'b'], 'a')
  const loading = loadUnknownPicks()
  store.removeUnknownPick('a')
  respond({ taskRuns: [toRun('a'), toRun('b')] })
  await loading
  expect(store.pickedIds).toEqual(['b'])
  expect(store.mapRunId).toBeUndefined()
})

it('adds the scenario of a what-if run later', async () => {
  answer(toRun('a', { whatIfScenarioId: 'spill' }))
  getScenarios.mockResolvedValue({
    whatIfScenarioDescriptors: [{ id: 'spill' }],
  } as never)
  const store = useTaskRunsStore()
  store.pickByIds(['a'], undefined)
  await loadUnknownPicks()
  expect(store.getTaskRunById('a')?.isWhatIf).toBe(true)
  await vi.waitFor(() =>
    expect(store.getTaskRunById('a')?.whatIfScenario).toEqual({ id: 'spill' }),
  )
})

it('has no filter for a display until the runs are known', async () => {
  const store = useTaskRunsStore()
  const filter = ref({ nodeId: 'a' })
  const afterPicks = useFilterAfterPicks(filter)
  expect(afterPicks.value).toBe(filter.value)
  store.pickByIds(['a'], undefined)
  expect(afterPicks.value).toBeUndefined()
  store.setPickState(['a'], 'gone')
  expect(afterPicks.value).toBe(filter.value)
})
