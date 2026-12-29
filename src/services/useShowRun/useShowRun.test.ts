import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { effectScope, nextTick, reactive, ref, type EffectScope } from 'vue'

import type { TaskRun } from '@/lib/taskruns'
import { useTaskRunSelection } from '@/services/useTaskRunSelection'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useShowRun } from '.'

const route = reactive({
  name: 'TopologySpatialDisplay',
  params: { nodeId: ['parent', 'node'] as string[] },
})
vi.mock('vue-router', () => ({ useRoute: () => route }))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.test/rest' },
}))
const colors = vi.hoisted(() => ({
  getColor: vi.fn(),
  assignColor: vi.fn(),
}))
vi.mock('@/stores/taskRunColors', () => ({
  useTaskRunColorsStore: () => colors,
}))

let scope: EffectScope
/** The run on the map, which follows the picked runs */
const shownOnMap = ref<string>()
const getTaskRuns = vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')

/** What FEWS has: for the node, and at all */
function setRuns(ofNode: string[], others: string[] = [], current = false) {
  const toRun = (id: string) => ({
    id,
    current,
    status: 'completed fully successful',
    time0: '2026-01-01T00:00:00Z',
    dispatchTime: '2026-01-01T00:00:00Z',
  })
  getTaskRuns.mockImplementation(((filter: { topologyNodeId?: string }) =>
    Promise.resolve({
      taskRuns: (filter.topologyNodeId ? ofNode : [...ofNode, ...others]).map(
        toRun,
      ),
    })) as never)
}

const picked = (taskRunId: string) =>
  ({ taskRunId, dispatchTimestamp: Date.now() }) as TaskRun

beforeEach(() => {
  setActivePinia(createPinia())
  Object.assign(route, {
    name: 'TopologySpatialDisplay',
    params: { nodeId: ['parent', 'node'] },
  })
  shownOnMap.value = undefined
  colors.assignColor.mockClear()
  getTaskRuns.mockReset()
  scope = effectScope()
  scope.run(() => useTaskRunSelection(shownOnMap))
})
afterEach(() => scope.stop())

const show = (taskRunId: string) =>
  scope.run(() => useShowRun())!.showRun({ taskRunId, dispatchTimestamp: 0 })

test('picks the run, with a colour, and it is on the map', async () => {
  setRuns(['run'])
  expect(await show('run')).toBe('shown')
  await nextTick()
  expect(useTaskRunsStore().selectedTaskRunIds).toEqual(['run'])
  expect(colors.assignColor).toHaveBeenCalledWith('run')
  expect(shownOnMap.value).toBe('run')
  expect(getTaskRuns).toHaveBeenCalledTimes(1)
  expect(getTaskRuns.mock.calls[0][0]).toMatchObject({ topologyNodeId: 'node' })
})

test.each([
  ['another run', 'other'],
  ['no run', undefined],
])('is on the map in place of %s, and the others stay', async (_, shown) => {
  setRuns(['run'])
  const store = useTaskRunsStore()
  store.toggleTaskRun(picked('other'))
  await nextTick()
  shownOnMap.value = shown
  expect(await show('run')).toBe('shown')
  await nextTick()
  expect(shownOnMap.value).toBe('run')
  expect(store.selectedTaskRunIds.toSorted()).toEqual(['other', 'run'])
})

test('is added to the charts once', async () => {
  route.name = 'TopologyTimeSeries'
  setRuns(['run'])
  useTaskRunsStore().toggleTaskRun(picked('other'))
  await show('run')
  expect(await show('run')).toBe('shown')
  expect(useTaskRunsStore().selectedTaskRuns).toHaveLength(2)
})

test('says when the display has no data of it, or FEWS does not know it', async () => {
  setRuns([], ['run'])
  expect(await show('run')).toBe('noData')
  expect(await show('removed')).toBe('unknown')
  getTaskRuns.mockRejectedValue(new Error('offline'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(await show('run')).toBe('failed')
  expect(useTaskRunsStore().selectedTaskRuns).toHaveLength(0)
})

test('picks nothing when it is the current run', async () => {
  setRuns(['run'], [], true)
  expect(await show('run')).toBe('current')
  useTaskRunsStore().toggleTaskRun(picked('other'))
  expect(await show('run')).toBe('currentBehindOther')
  expect(useTaskRunsStore().selectedTaskRunIds).toEqual(['other'])
  // Not on a map that the user put back on the current run
  shownOnMap.value = 'run'
  expect(await show('run')).toBe('current')
})

test('says it when a map was put on a pick by hand', async () => {
  setRuns(['run'], [], true)
  useTaskRunsStore().toggleTaskRun(picked('other'), { leaveMaps: true })
  expect(await show('run')).toBe('current')
  shownOnMap.value = 'other'
  expect(await show('run')).toBe('currentBehindOther')
})

test('says it when a map stays on a former current run', async () => {
  setRuns(['run'], [], true)
  useTaskRunsStore().toggleTaskRun(picked('other'), { leaveMaps: true })
  // Put on the run that was current then, which is no pick
  shownOnMap.value = 'old'
  expect(await show('run')).toBe('currentBehindOther')
})

test('says where to look when the display does not show runs', async () => {
  route.name = 'TopologyReports'
  setRuns(['run'])
  expect(await show('run')).toBe('elsewhere')
  expect(useTaskRunsStore().selectedTaskRunIds).toEqual(['run'])
})

test('a dashboard has nodes of its own', async () => {
  route.name = 'TopologyDashboard'
  setRuns([], ['run'])
  expect(await show('run')).toBe('shown')
})

test('shows the last one that was asked for, not the last answer', async () => {
  setRuns(['slow', 'fast'])
  const answerNow = getTaskRuns.getMockImplementation()!
  let answerSlow = () => {}
  getTaskRuns.mockImplementationOnce(async (filter) => {
    await new Promise<void>((resolve) => (answerSlow = resolve))
    return answerNow(filter)
  })
  const slow = show('slow')
  expect(await show('fast')).toBe('shown')
  answerSlow()
  expect(await slow).toBe('overtaken')
  await nextTick()
  expect(shownOnMap.value).toBe('fast')
  expect(useTaskRunsStore().selectedTaskRunIds).toEqual(['fast'])
})
