// @vitest-environment jsdom
import { createPinia } from 'pinia'
import { createApp, h, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { usePeriodInAddress } from '@/services/usePeriodInAddress'
import { useDisplayTime, type DisplayTime } from '@/services/useDisplayTime'
import { useAlertsStore } from '@/stores/alerts'
import { useConfigStore } from '@/stores/config'
import { useSystemTimeStore, type SelectedPeriod } from '@/stores/systemTime'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'

const backend = vi.hoisted(() => ({
  time: '2026-10-29T12:00:00Z',
  delay: 0,
}))

vi.mock('@/services/system-time', () => ({
  systemTimeAuthority: {
    syncFromBackend: async () => {
      await new Promise((resolve) => setTimeout(resolve, backend.delay))
      return {
        systemTime: new Date(backend.time),
        fetchedAtClientMs: Date.now(),
      }
    },
    now: () => new Date('2026-10-29T12:00:00Z'),
    hasAnchor: () => true,
  },
}))

const week = '-P1W/PT0S'
const month = '-P1M/PT0S'
const may = '2026-05-03T00:00+02:00/2026-05-23T00:00+02:00'
const interval = { start: { weeks: -1 }, end: { seconds: 0 } }
const empty = { render: () => null }

let unmount: () => void

/** The app at an address; the display has a time slider */
async function open(path: string, isZoneKnown = ref(true)) {
  // How long the page takes for another query
  const slow = { ms: 0 }
  let display!: DisplayTime
  const Display = {
    setup() {
      display = useDisplayTime(true)
      return () => null
    },
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', component: empty, meta: { layout: 'EmptyLayout' } },
      { path: '/slow', component: empty, beforeEnter: () => wait(1000) },
      { path: '/refused', component: empty, beforeEnter: () => false },
      { path: '/strips', component: empty },
      { path: '/:path(.*)*', component: Display },
    ],
  })
  // A page that does not keep the query
  router.beforeEach((to) =>
    to.path === '/strips' && to.query.period ? '/strips' : undefined,
  )
  router.beforeEach((to, from) =>
    to.path === from.path && slow.ms
      ? new Promise<void>((resolve) => setTimeout(resolve, slow.ms))
      : undefined,
  )
  const app = createApp({
    setup() {
      const config = useConfigStore()
      config.general = {
        ...config.general,
        timeSettings: {
          viewPeriodPresets: [
            { label: 'Last week', unit: 'week', start: '-1', end: '0' },
          ],
        },
      } as typeof config.general
      usePeriodInAddress(isZoneKnown)
      return () => h(RouterView)
    },
  })
  app.use(createPinia())
  app.use(createI18n({ legacy: false, missingWarn: false }))
  const replace = vi.spyOn(router, 'replace')
  // As at the start of the app: mounted while the first page is on its way
  app.use(router)
  void router.push(path)
  app.mount(document.createElement('div'))
  unmount = () => app.unmount()
  const store = useSystemTimeStore()
  await wait(0)
  await wait(50)
  return {
    router,
    store,
    replace,
    display,
    slow,
    period: () => router.currentRoute.value.query.period,
    path: () => router.currentRoute.value.path,
    alerts: useAlertsStore(),
  }
}

const wait = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms)
}

beforeEach(() => {
  vi.useFakeTimers()
  setDisplayTimeZone('Europe/Amsterdam')
  backend.time = '2026-10-29T12:00:00Z'
  backend.delay = 0
})
afterEach(() => {
  unmount()
  vi.useRealTimers()
  setDisplayTimeZone(SYSTEM_TIME_ZONE)
})

describe('an address with a period', () => {
  it('has a moving period with the name of the preset', async () => {
    const { store, replace } = await open(`/map?period=${week}`)
    expect(store.selectedInterval).toMatchObject({ label: 'Last week' })
    expect(store.isRunningWindow).toBe(true)
    // A week of the calendar, over the end of summer time
    expect(store.startTime).toEqual(new Date('2026-10-22T11:00:00Z'))
    expect(replace).not.toHaveBeenCalled()
  })

  it.each([
    ['whole days', { days: ['2026-12-03', '2026-12-05'] }],
    [
      'with hours',
      {
        start: new Date('2026-12-03T06:30:00Z'),
        end: new Date('2026-12-05T10:00:00Z'),
      },
    ],
    ['moving', { interval }],
  ])('asks the same data after a reload, %s', async (_, choice) => {
    const { store, router } = await open('/map')
    store.selectPeriod({ interval: 'custom', ...choice } as SelectedPeriod)
    await wait(50)
    const asked = { ...store.requestWindow }
    const days = store.customDays
    const address = router.currentRoute.value.fullPath
    unmount()

    const reloaded = await open(address)
    expect(reloaded.store.requestWindow).toEqual(asked)
    expect(reloaded.store.customDays).toEqual(days)
    // Days are those of the zone the user chooses; times stay
    setDisplayTimeZone('UTC')
    await wait(50)
    expect(reloaded.store.startTime).toEqual(
      days
        ? new Date('2026-12-03T00:00:00Z')
        : asked.startTime && expect.any(Date),
    )
    if (!days) expect(reloaded.store.requestWindow).toEqual(asked)
  })

  it.each([
    // The zone of the user is not that of the browser: once it is known the
    // days are there again
    [
      'UTC',
      '2026-12-03T00:00Z/2026-12-06T00:00Z',
      ['2026-12-03', '2026-12-05'],
    ],
    // Days of another zone: the same moments
    ['UTC', '2026-12-03T00:00+01:00/2026-12-06T00:00+01:00', undefined],
  ])(
    'keeps its moments when the zone is known later',
    async (zone, text, days) => {
      const isZoneKnown = ref(false)
      const { store } = await open(
        `/map?period=${encodeURIComponent(text)}`,
        isZoneKnown,
      )
      setDisplayTimeZone(zone)
      await wait(50)
      isZoneKnown.value = true
      await wait(50)
      expect(store.startTime).toEqual(new Date(text.split('/')[0]))
      expect(store.customDays).toEqual(days)
    },
  )

  it('has a fixed period, also for a reader in another zone', async () => {
    setDisplayTimeZone('UTC')
    const address = `/map?period=${encodeURIComponent(may)}`
    const { store, period, replace } = await open(address)
    expect(store.startTime).toEqual(new Date('2026-05-02T22:00:00Z'))
    expect(store.endTime).toEqual(new Date('2026-05-22T22:00:00Z'))
    expect(period()).toBe(may)
    expect(replace).not.toHaveBeenCalled()
    // The zone of the user can be known later: the times stay
    setDisplayTimeZone('Asia/Kolkata')
    await wait(50)
    expect(store.startTime).toEqual(new Date('2026-05-02T22:00:00Z'))
  })

  it('has the default and a message when it cannot be read', async () => {
    const { store, period, path, router, alerts } = await open(
      '/map?period=<b>x</b>&keep=1#top',
    )
    expect(store.selectedInterval).toBe('default')
    expect(period()).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe('/map?keep=1#top')
    expect(path()).toBe('/map')
    expect(alerts.alerts).toHaveLength(1)
    expect(alerts.alerts[0].message).not.toContain('<b>')
  })

  it('waits for the first FEWS time, and at most 5 s', async () => {
    backend.time = '2026-03-01T00:00:00Z'
    backend.delay = 3000
    const { store } = await open(`/map?period=${week}`)
    expect(store.isAwaitingPeriod).toBe(true)
    await wait(3000)
    expect(store.isAwaitingPeriod).toBe(false)
    expect(store.endTime).toEqual(new Date('2026-03-01T00:00:00Z'))
    unmount()

    backend.delay = 20_000
    const late = await open(`/map?period=${week}`)
    await wait(4900)
    expect(late.store.isAwaitingPeriod).toBe(true)
    await wait(100)
    expect(late.store.isAwaitingPeriod).toBe(false)
  })

  it('does not wait with a fixed period', async () => {
    backend.delay = 3000
    const { store } = await open(`/map?period=${encodeURIComponent(may)}`)
    expect(store.isAwaitingPeriod).toBe(false)
  })
})

describe('the period of the user', () => {
  it('is written once, and not when it moves', async () => {
    const { store, period, replace } = await open('/map?keep=1')
    expect(replace).not.toHaveBeenCalled()
    store.selectPeriod({ interval })
    await wait(50)
    expect(period()).toBe(week)
    backend.time = '2026-10-29T12:10:00Z'
    await wait(600_000)
    expect(store.endTime).toEqual(new Date(backend.time))
    expect(replace).toHaveBeenCalledTimes(1)

    store.selectDays(['2026-05-03', '2026-05-22'])
    await wait(50)
    expect(period()).toBe(may)
    // Whole days stay whole days
    expect(store.customDays).toEqual(['2026-05-03', '2026-05-22'])

    store.selectPeriod({ interval: 'default' })
    await wait(50)
    expect(period()).toBeUndefined()
  })

  it('stays in the address when a chart asks for a longer one', async () => {
    const { store, period, replace } = await open(`/map?period=${week}`)
    const chart = Symbol('chart')
    store.extendPeriod(chart, ['2026-10-01', '2026-10-29'])
    await wait(50)
    expect(period()).toBe(week)
    store.leaveExtension(chart)
    await wait(50)
    expect(period()).toBe(week)
    expect(replace).not.toHaveBeenCalled()
  })

  it('does not get the longer period of a chart, also not as the only one', async () => {
    const { store, period } = await open('/map')
    store.extendPeriod(Symbol('chart'), ['2026-10-01', '2026-10-29'])
    await wait(50)
    expect(period()).toBeUndefined()
  })

  it('comes back each time a link to the page itself drops it', async () => {
    const { router, store, period } = await open('/map')
    store.selectPeriod({ interval })
    await wait(50)
    for (let i = 0; i < 3; i++) {
      await router.push('/map')
      expect(period()).toBeUndefined()
      await wait(50)
      expect(period()).toBe(week)
    }
  })

  it('is the newest one when it changes while the former is written', async () => {
    const { store, period, slow } = await open('/map')
    slow.ms = 100
    store.selectPeriod({ interval: { ...interval, start: { months: -1 } } })
    await wait(50)
    store.selectPeriod({ interval })
    await wait(500)
    expect(period()).toBe(week)
    expect(store.startTime).toEqual(new Date('2026-10-22T11:00:00Z'))
  })

  it('is written after a navigation that took its place and was refused', async () => {
    const { router, store, period, path, slow } = await open('/map')
    slow.ms = 100
    store.selectPeriod({ interval })
    await wait(50)
    expect(await router.push('/refused')).toBeDefined()
    await wait(500)
    expect([path(), period()]).toEqual(['/map', week])
  })

  it('goes along to another page, but not to the login', async () => {
    const { router, store, period } = await open(`/map?period=${week}`)
    await router.push('/other?a=1')
    await wait(50)
    expect(router.currentRoute.value.query).toEqual({ a: '1', period: week })
    await router.push('/login')
    await wait(50)
    expect(period()).toBeUndefined()
    expect(store.isRunningWindow).toBe(true)
  })

  it('does not cancel a navigation, and is not lost by a copied query', async () => {
    const { router, store, period, path } = await open(`/map?period=${week}`)
    const navigation = router.push({
      path: '/slow',
      query: router.currentRoute.value.query,
    })
    store.selectPeriod({ interval: { ...interval, start: { months: -1 } } })
    await wait(500)
    expect(path()).toBe('/map')
    await wait(1000)
    expect(await navigation).toBeUndefined()
    expect(path()).toBe('/slow')
    expect(period()).toBe(month)
  })

  it('does not go on for ever on a page that drops the query', async () => {
    const { router, replace, store } = await open(`/map?period=${week}`)
    await router.push('/strips')
    await wait(5000)
    expect(replace.mock.calls.length).toBeLessThan(3)
    expect(store.isRunningWindow).toBe(true)
  })

  it('comes back with back and forward', async () => {
    const { router, store, period, path } = await open(`/a?period=${week}`)
    await router.push('/b')
    await wait(50)
    store.selectPeriod({ interval: { ...interval, start: { months: -1 } } })
    await wait(50)
    expect(period()).toBe(month)

    router.back()
    await wait(50)
    expect([path(), period()]).toEqual(['/a', week])
    expect(store.selectedInterval).toMatchObject({ label: 'Last week' })
    router.forward()
    await wait(50)
    expect([path(), period()]).toEqual(['/b', month])
    expect(store.selectedInterval).toMatchObject({ start: { months: -1 } })
  })

  it('and the time are both written when they change together', async () => {
    const { router, store, display } = await open('/map')
    display.doFollowNow.value = false
    display.selectedDate.value = new Date('2026-10-29T06:00:00Z')
    await wait(399)
    store.selectPeriod({ interval })
    await wait(1000)
    expect(router.currentRoute.value.query).toEqual({
      period: week,
      time: '2026-10-29T06:00:00.000Z',
    })
    expect(display.selectedDate.value).toEqual(new Date('2026-10-29T06:00:00Z'))
  })
})

it('gives the time of a display that is left to no other page', async () => {
  const { router, display } = await open('/map')
  display.doFollowNow.value = false
  display.selectedDate.value = new Date('2026-10-29T06:00:00Z')
  await wait(1000)
  await router.push('/strips')
  await wait(1000)
  expect(router.currentRoute.value.fullPath).toBe('/strips')
})
