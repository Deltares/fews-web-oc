// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vite-plus/test'
import { effectScope, nextTick, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import type { LocationQuery } from 'vue-router'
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

const pageQuery = ref<LocationQuery>({})
beforeEach(() => (pageQuery.value = {}))

function setup() {
  const store = useTaskRunsStore()
  const link = effectScope().run(() => useRunsOfLink(() => pageQuery.value))!
  return { store, charts: useShownRunsStore(), link }
}

const addMap = (
  fetchCurrentRun: () => Promise<TaskRun | undefined>,
  id?: string,
  isKeptShown = false,
) =>
  useMapRunsStore().addMap({
    getTaskRunId: () => id,
    select: () => {},
    fetchCurrentRun,
    isKeptShown: () => isKeptShown,
  })

const texts = en.share.runs
const t0 = new Date('2026-12-28T12:00:00Z')

it('follows the current run without picks, and has them by default', () => {
  const { store, link } = setup()
  expect(link.hasRuns.value).toBe(false)
  expect(link.choice.value).toBe('follow')
  expect(link.texts.value).toEqual(['Follows the current run'])
  expect(link.query.value).toEqual({ runs: undefined, mapRun: undefined })

  store.toggleTaskRun(run('x'))
  store.toggleTaskRun(run('y'))
  store.toggleTaskRun(run('z'))
  expect(link.hasRuns.value).toBe(true)
  expect(link.choice.value).toBe('picks')
  expect(link.texts.value).toEqual([
    'Follows the current run',
    'Also holds 3 runs',
  ])

  link.choice.value = 'follow'
  expect(link.query.value).toEqual({ runs: undefined, mapRun: undefined })
  expect(link.texts.value).toEqual(['Follows the current run'])
})

it('says that the link holds a run for the map, also without a map here', () => {
  const { store, link } = setup()
  // On a page with charts, and as long as the run is not known
  store.pickByIds(['x'], 'x')
  for (const state of ['loading', 'failed'] as const) {
    store.setPickState(['x'], state)
    expect(link.query.value).toEqual({ runs: 'x', mapRun: 'x' })
    expect(link.texts.value).toEqual(['The map holds run x'])
  }
  store.renewTaskRuns([run('x')])
  // The run is named once, and not counted again
  expect(link.texts.value).toEqual(['The map holds run Run x'])
  store.toggleTaskRun(run('y'))
  expect(link.texts.value).toEqual([
    'The map holds run Run x',
    'Also holds run Run y',
  ])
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
  expect(link.texts.value).toEqual([
    'The map holds run Run now',
    'Also holds run Run x',
    'Does not hold the time',
  ])
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('says whether the link holds the time', async () => {
  const { link } = setup()
  addMap(async () => run('now'))
  pageQuery.value = { time: '2026-12-28T12:00:00Z' }
  expect(link.texts.value).toEqual([
    'Follows the current run',
    expect.stringMatching(/^Holds the time 28 Dec/),
  ])
  link.choice.value = 'hold'
  await flush()
  expect(link.texts.value.at(-1)).toMatch(/^Holds the time 28 Dec/)
})

it('holds the runs of the charts, and names those that it cannot', async () => {
  const { charts, link } = setup()
  charts.setRuns('chart', [], [{ taskRunId: 'now', name: 'Coastal', t0 }])
  link.choice.value = 'hold'
  await flush()
  expect(link.query.value).toEqual({ runs: 'now', mapRun: undefined })
  expect(link.texts.value).toEqual([
    'Follows the current run',
    expect.stringMatching(/^Also holds run Coastal, T0 28 Dec/),
    texts.withoutTime,
  ])

  // A newer run came while the chart is open, and has no id
  charts.setRuns(
    'chart',
    [],
    [
      { taskRunId: 'now', name: 'Coastal', t0 },
      { name: 'CoastalForecast', t0 },
    ],
  )
  expect(link.query.value?.runs).toBe('now')
  expect(link.texts.value).toContainEqual(
    expect.stringMatching(/^Not held, .*: CoastalForecast, T0 28 Dec/),
  )
  charts.setRuns('chart', [], [{ name: 'CoastalForecast', t0 }])
  expect(link.query.value).toBeUndefined()
  expect(link.texts.value).toEqual([texts.unknown])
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
  expect(link.texts.value).toEqual([texts.unknown])
  result.value = 'fail'
  await link.retry()
  expect(link.texts.value).toEqual([texts.failed])
  expect(link.query.value).toBeUndefined()
  result.value = 'ok'
  const retry = link.retry()
  // The button to try again stays until there is an answer
  expect([link.hasFailed.value, link.isLoading.value]).toEqual([true, true])
  expect(link.texts.value).toEqual([en.common.loading])
  await retry
  expect(link.hasFailed.value).toBe(false)
  expect(link.query.value).toEqual({ runs: 'now', mapRun: 'now' })
})

it('says it when the maps differ, and leaves out a run that is gone', async () => {
  const { store, link } = setup()
  store.pickByIds(['gone', 'x'], undefined)
  store.renewTaskRuns([run('x')])
  store.setPickState(['gone'], 'gone')
  addMap(async () => run('now'))
  addMap(async () => run('now'), 'x')
  expect(link.texts.value).toEqual([
    'Follows the current run',
    'Also holds run Run x',
    texts.mapsDiffer,
  ])
  link.choice.value = 'hold'
  await flush()
  expect(link.query.value).toEqual({ runs: 'now,x', mapRun: 'now' })
  expect(link.texts.value).toEqual([
    'The map holds run Run now',
    'Also holds run Run x',
    texts.mapsDiffer,
    texts.withoutTime,
  ])
})

it('says that the kept picture is not in the link', async () => {
  const { link } = setup()
  addMap(async () => run('now'), undefined, true)
  link.choice.value = 'hold'
  await flush()
  expect(link.texts.value).toContain(texts.withoutKept)
})

it('says how many runs do not fit', async () => {
  const { store, link } = setup()
  for (let id = 1; id <= 21; id++) store.toggleTaskRun(run(`${id}`))
  expect(link.query.value?.runs?.split(',')).toHaveLength(20)
  expect(link.texts.value).toContain('1 run does not fit in the link')
})

it('keeps the run of the map when not all runs fit', async () => {
  const { charts, link } = setup()
  const ids = ['now', ...Array.from({ length: 21 }, (_, i) => `run-${i}`)]
  const runs = ids.map((taskRunId) => ({ taskRunId, name: taskRunId, t0 }))
  charts.setRuns('chart', [], runs)
  addMap(async () => run('now'))
  link.choice.value = 'hold'
  await flush()
  expect(link.query.value?.mapRun).toBe('now')
  expect(link.query.value?.runs?.split(',')).toHaveLength(20)
  expect(link.texts.value).toEqual([
    expect.stringMatching(/^The map holds run now, T0 /),
    'Also holds 19 runs',
    '2 runs do not fit in the link',
    texts.withoutTime,
  ])
})
