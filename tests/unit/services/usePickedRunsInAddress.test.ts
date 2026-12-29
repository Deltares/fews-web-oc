// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { createApp, h, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { TaskRun } from '@/lib/taskruns'
import { usePickedRunsInAddress } from '@/services/usePickedRunsInAddress'
import { useStateInAddress } from '@/services/useStateInAddress'
import { useTaskRunSelection } from '@/services/useTaskRunSelection'
import { useAlertsStore } from '@/stores/alerts'
import { useTaskRunsStore } from '@/stores/taskRuns'

const { load, colors } = vi.hoisted(() => ({
  load: vi.fn(),
  colors: { assignColor: vi.fn(), releaseColor: vi.fn() },
}))
vi.mock('@/services/usePickedRuns', () => ({ loadUnknownPicks: load }))
vi.mock('@/stores/taskRunColors', () => ({
  useTaskRunColorsStore: () => colors,
}))

const run = (taskRunId: string, options: Partial<TaskRun> = {}) =>
  ({
    taskRunId,
    workflowId: 'coastal',
    dispatchTimestamp: 1,
    ...options,
  }) as TaskRun

const wait = (ms = 10) => vi.advanceTimersByTimeAsync(ms)
let unmount: () => void

/** The app at an address, of which `/map…` has a map */
async function open(path: string, known: TaskRun[] = []) {
  const chosen = ref<string>()
  const MapPage = {
    setup() {
      chosen.value = useTaskRunsStore().mapRunId
      useTaskRunSelection(chosen, { isKept: true })
      return () => null
    },
  }
  const empty = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', component: empty, meta: { layout: 'EmptyLayout' } },
      { path: '/map/:node', component: MapPage },
      { path: '/:path(.*)*', component: empty },
    ],
  })
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useTaskRunsStore()
  store.setCurrentTaskRuns(known)
  const other = ref('1')
  const app = createApp({
    setup() {
      usePickedRunsInAddress()
      // Another state of the app that changes at the same moment
      useStateInAddress({
        names: ['other'],
        toQuery: () => ({ other: other.value }),
        isOfApp: () => false,
        takeOver: () => {},
      })
      return () => h(RouterView)
    },
  })
  app.use(pinia)
  app.use(createI18n({ legacy: false, missingWarn: false }))
  app.use(router)
  void router.push(path)
  app.mount(document.createElement('div'))
  unmount = () => app.unmount()
  await wait()
  const query = () => {
    const { runs, mapRun } = router.currentRoute.value.query
    return { runs, mapRun } as Record<string, string | undefined>
  }
  return { router, store, chosen, query, other }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
})
afterEach(() => {
  unmount()
  vi.useRealTimers()
})

it('has nothing in the address without picks', async () => {
  const { router, store } = await open('/map/a')
  expect(router.currentRoute.value.fullPath).toBe('/map/a?other=1')
  store.toggleTaskRun(run('x'))
  await wait()
  store.clearPicks()
  await wait()
  expect(router.currentRoute.value.fullPath).toBe('/map/a?other=1')
})

it('writes picks and the run of the map, also to the next page', async () => {
  const { router, store, chosen, query, other } = await open('/map/a')
  store.toggleTaskRun(run('x'))
  store.toggleTaskRun(run('y'), { leaveMaps: true })
  other.value = '2'
  await wait()
  expect(chosen.value).toBe('x')
  expect(query()).toEqual({ runs: 'x,y', mapRun: 'x' })
  expect(router.currentRoute.value.query.other).toBe('2')

  // Charts, without the query in the link, and back to a map of another node
  await router.push('/charts')
  await wait()
  expect(query()).toEqual({ runs: 'x,y', mapRun: 'x' })
  await router.push('/map/b')
  await wait()
  expect(chosen.value).toBe('x')
  // Not a step of its own in the history
  router.back()
  await wait()
  router.back()
  await wait()
  expect(router.currentRoute.value.path).toBe('/map/a')
  expect(store.pickedIds).toEqual(['x', 'y'])
})

it('takes over the runs of a link, and asks for them once', async () => {
  const { store, chosen, query } = await open('/map/a?runs=x,y&mapRun=y')
  expect(store.pickedIds).toEqual(['x', 'y'])
  expect(store.isLoadingPicks).toBe(true)
  expect(load).toHaveBeenCalledTimes(1)
  expect(colors.assignColor.mock.calls.map(([id]) => id)).toEqual(['x', 'y'])
  expect(chosen.value).toBe('y')

  store.renewTaskRuns([run('x'), run('y')])
  await wait()
  expect(chosen.value).toBe('y')
  expect(query()).toEqual({ runs: 'x,y', mapRun: 'y' })
})

it('leaves the map on the current run when the link does', async () => {
  const { store, chosen, query } = await open('/map/a?runs=x,y')
  store.renewTaskRuns([run('x'), run('y')])
  await wait()
  expect(chosen.value).toBeUndefined()
  expect(query()).toEqual({ runs: 'x,y', mapRun: undefined })
})

it('does not keep the id of a run that was chosen as the current one', async () => {
  const current = run('now', { isCurrent: true })
  const { router, store, chosen, query } = await open('/map/a', [current])
  store.toggleTaskRun(run('x'))
  await wait()
  chosen.value = 'now'
  await wait()
  expect(query()).toEqual({ runs: 'x', mapRun: undefined })
  await router.push('/charts')
  await router.push('/map/b')
  await wait()
  expect(chosen.value).toBeUndefined()

  // Ticked it is a pick, which holds this run
  chosen.value = 'now'
  store.toggleTaskRun(current)
  await wait()
  expect(query()).toEqual({ runs: 'x,now', mapRun: 'now' })
})

it('goes back to the picks of a former page', async () => {
  const { router, store, chosen } = await open('/map/a')
  store.toggleTaskRun(run('x'))
  await wait()
  await router.push('/map/b')
  await wait()
  store.toggleTaskRun(run('y'))
  store.toggleTaskRun(run('x'))
  await wait()
  expect([store.pickedIds, chosen.value]).toEqual([['y'], 'y'])

  router.back()
  await wait()
  // The run is not known any more, so it is asked for
  expect([store.pickedIds, chosen.value]).toEqual([['x'], 'x'])
  expect(load).toHaveBeenCalledTimes(1)
  expect(colors.releaseColor).toHaveBeenCalledWith('y')
})

it('ignores what is no id, and says so', async () => {
  const { store } = await open(
    `/map/a?runs=${encodeURIComponent('<b>,x')}&mapRun=%2F..`,
  )
  expect(store.pickedIds).toEqual(['x'])
  expect(store.mapRunId).toBeUndefined()
  expect(useAlertsStore().alerts).toHaveLength(1)
})

it('says it at the tick that is one too many for the address', async () => {
  const { store, query } = await open('/map/a')
  const messages = () => useAlertsStore().alerts
  for (let id = 1; id <= 20; id++) store.toggleTaskRun(run(`${id}`))
  await wait()
  expect(messages()).toHaveLength(0)
  store.toggleTaskRun(run('21'))
  await wait()
  expect(messages()).toMatchObject([{ type: 'warning' }])
  expect(query().runs?.split(',')).toHaveLength(20)
  // Once, and nothing is taken away from what is picked
  store.toggleTaskRun(run('22'))
  await wait()
  expect(messages()).toHaveLength(1)
  expect(store.pickedIds).toHaveLength(22)
})

it('leaves the page to sign in alone', async () => {
  const redirect = encodeURIComponent('/map/a?runs=x&mapRun=x')
  const { router, store, query } = await open(`/login?redirect=${redirect}`)
  expect(store.pickedIds).toEqual([])
  await router.replace(router.currentRoute.value.query.redirect as string)
  await wait()
  expect(store.pickedIds).toEqual(['x'])
  expect(query()).toEqual({ runs: 'x', mapRun: 'x' })
})

it('keeps a run that is gone until it is removed', async () => {
  const { store, chosen, query } = await open('/map/a?runs=x,y&mapRun=x')
  store.renewTaskRuns([run('y')])
  store.setPickState(['x'], 'gone')
  await wait()
  expect(query()).toEqual({ runs: 'x,y', mapRun: 'x' })
  store.removeUnknownPick('x')
  await wait()
  // The map showed the current run, and does not go to another old one
  expect(chosen.value).toBeUndefined()
  expect(query()).toEqual({ runs: 'y', mapRun: undefined })
})
