// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vite-plus/test'
import { effectScope, nextTick, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import type { TaskRun } from '@/lib/taskruns'
import { useRunsOfLink } from '@/services/useRunsOfLink'
import { useMapRunsStore } from '@/stores/mapRuns'
import { useShownRunsStore } from '@/stores/shownRuns'
import { useTaskRunsStore } from '@/stores/taskRuns'

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
vi.mock('vue-i18n', async (original) => ({
  ...(await original<object>()),
  useI18n: () => i18n.global,
}))
vi.mock('@/services/useRunName', () => ({
  useRunName: () => ({ getRunName: (run: TaskRun) => `Run ${run.taskRunId}` }),
}))

const run = (taskRunId: string) =>
  ({ taskRunId, workflowId: 'coastal', timeZeroTimestamp: 1 }) as TaskRun
const flush = async () => {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve))
}

beforeEach(() => setActivePinia(createPinia()))

function setup() {
  const store = useTaskRunsStore()
  const link = effectScope().run(() => useRunsOfLink())!
  return { store, maps: useMapRunsStore(), charts: useShownRunsStore(), link }
}

const addMap = (
  fetchCurrentRun: () => Promise<TaskRun | undefined>,
  id?: string,
) =>
  useMapRunsStore().addMap({
    getTaskRunId: () => id,
    select: () => {},
    fetchCurrentRun,
  })

it('follows the current run without picks, and has them by default', () => {
  const { store, link } = setup()
  expect(link.hasRuns.value).toBe(false)
  expect(link.choice.value).toBe('follow')
  expect(link.texts.value).toEqual(['Follows the current run'])
  expect(link.query.value).toEqual({ runs: undefined, mapRun: undefined })

  store.toggleTaskRun(run('x'))
  store.toggleTaskRun(run('y'))
  store.mapRunId = 'x'
  expect(link.hasRuns.value).toBe(true)
  expect(link.choice.value).toBe('picks')
  expect(link.texts.value).toEqual([
    'Follows the current run',
    'With 2 picked runs',
  ])
  expect(link.query.value).toEqual({ runs: 'x,y', mapRun: 'x' })
  addMap(async () => run('now'), 'x')
  expect(link.texts.value).toEqual(['Holds run Run x', 'With 2 picked runs'])

  link.choice.value = 'follow'
  expect(link.query.value).toEqual({ runs: undefined, mapRun: undefined })
})

it('holds the current run of the map, which is asked for once', async () => {
  const { store, link } = setup()
  const fetch = vi.fn(async () => run('now'))
  addMap(fetch)
  store.toggleTaskRun(run('x'), { leaveMaps: true })
  expect(fetch).not.toHaveBeenCalled()

  link.choice.value = 'hold'
  await nextTick()
  // No link that does not do what is asked
  expect(link.query.value).toBeUndefined()
  await flush()
  expect(link.query.value).toEqual({ runs: 'x,now', mapRun: 'now' })
  expect(link.texts.value).toEqual(['Holds run Run now', 'With 1 picked run'])
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('holds the current run of the charts, also when a newer one comes', async () => {
  const { charts, link } = setup()
  const t0 = new Date('2026-12-28T12:00:00Z')
  charts.setCurrentRuns('chart', [{ taskRunId: 'now', name: 'Coastal', t0 }])
  link.choice.value = 'hold'
  await flush()
  expect(link.query.value).toEqual({ runs: 'now', mapRun: undefined })
  expect(link.texts.value[0]).toMatch(/^Holds run Coastal, T0 /)
  charts.setCurrentRuns('chart', [{ taskRunId: 'newer', name: 'Coastal', t0 }])
  await flush()
  expect(link.query.value?.runs).toBe('newer')
})

it('has no link when the run is not known or not loaded', async () => {
  const { link } = setup()
  const result = ref<'none' | 'fail' | 'ok'>('none')
  addMap(async () => {
    if (result.value === 'fail') throw new Error('offline')
    return result.value === 'ok' ? run('now') : undefined
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  link.choice.value = 'hold'
  await flush()
  expect(link.query.value).toBeUndefined()
  expect(link.texts.value).toEqual([en.share.runs.unknown])
  result.value = 'fail'
  await link.retry()
  expect(link.hasFailed.value).toBe(true)
  expect(link.query.value).toBeUndefined()
  result.value = 'ok'
  await link.retry()
  expect(link.query.value).toEqual({ runs: 'now', mapRun: 'now' })
})

it('says it when the maps differ, and leaves out a run that is gone', async () => {
  const { store, link } = setup()
  store.pickByIds(['gone', 'x'], 'x')
  store.renewTaskRuns([run('x')])
  store.setPickState(['gone'], 'gone')
  addMap(async () => run('now'), 'x')
  addMap(async () => run('now'))
  link.choice.value = 'hold'
  await flush()
  expect(link.query.value).toEqual({ runs: 'x,now', mapRun: 'x' })
  expect(link.texts.value).toContain(en.share.runs.mapsDiffer)
})
