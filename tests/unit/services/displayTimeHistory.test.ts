// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { type App, createApp, defineComponent, h } from 'vue'
import {
  createRouter,
  createWebHistory,
  RouterView,
  type Router,
} from 'vue-router'
import {
  createTimeHistory,
  forgetFormerTimes,
} from '@/services/useDisplayTime/formerTimes'
import {
  chosenTime,
  useDisplayTime,
  useTimeOfAddress,
  type DisplayTime,
} from '@/services/useDisplayTime'

const time = '2026-12-25T05:00:00.000Z'
const later = '2026-12-25T07:00:00.000Z'
const map = (id: string) => `/topology/main/node/${id}/map`
const charts = '/topology/main/node/a/series'

/**
 * The history of the browser, which has the entries of the tab: a test adds
 * to those of the tests before it, and only goes back to its own
 */
describe('a chosen time in the history, after now is followed', () => {
  let app: App | undefined
  let router: Router
  let display: DisplayTime

  async function open(path?: string) {
    const MapView = defineComponent({
      setup() {
        display = useDisplayTime(true)
        return () => null
      },
    })
    router = createRouter({
      history: createTimeHistory(),
      routes: [
        { path: '/topology/:topologyId/node/:nodeId+/map', component: MapView },
        {
          path: '/topology/:topologyId/node/:nodeId+/series',
          component: { render: () => null },
        },
      ],
    })
    if (path !== undefined) await router.push(path)
    else await router.replace(window.location.pathname + window.location.search)
    app = createApp({
      setup: () => useTimeOfAddress(),
      render: () => h(RouterView),
    })
    app.use(router)
    app.mount(document.createElement('div'))
    await rest()
  }

  /** Longer than the rest of the slider before the URL gets its time */
  const rest = () => new Promise((resolve) => setTimeout(resolve, 450))
  const goTo = async (path: string) => {
    await router.push(path)
    await rest()
  }
  const go = async (delta: number) => {
    const popped = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    )
    router.go(delta)
    await popped
    await rest()
  }
  /** As the slider does it */
  const choose = async (date: string) => {
    display.requestedDate.value = undefined
    display.doFollowNow.value = false
    display.selectedDate.value = new Date(date)
    await rest()
  }
  const follow = async () => {
    display.requestedDate.value = undefined
    display.doFollowNow.value = true
    await rest()
  }
  /** The address, as the router and as the browser have it, and the time */
  const state = () => {
    const url = router.currentRoute.value.fullPath
    expect(window.location.pathname + window.location.search).toBe(url)
    return {
      url,
      time: display.doFollowNow.value
        ? undefined
        : display.selectedDate.value?.toISOString(),
    }
  }

  beforeEach(() => {
    sessionStorage.clear()
    chosenTime.value = undefined
  })
  afterEach(() => app?.unmount())

  it('does not come back by back or forward', async () => {
    await open(map('a'))
    await choose(time)
    await goTo(map('b'))
    await goTo(map('c'))
    await go(-1)
    await follow()
    expect(state()).toEqual({ url: map('b'), time: undefined })

    await go(-1)
    expect(state()).toEqual({ url: map('a'), time: undefined })
    await go(1)
    expect(state()).toEqual({ url: map('b'), time: undefined })
    // An entry that was ahead when now was followed
    await go(1)
    expect(state()).toEqual({ url: map('c'), time: undefined })
    expect(chosenTime.value).toBeUndefined()
  })

  it('stays away after the entry was left and visited again', async () => {
    await open(map('a'))
    await choose(time)
    await goTo(map('b'))
    await follow()
    await go(-1)
    // The router writes the address of an entry again when it leaves it
    await goTo(map('d'))
    await go(-1)
    expect(state()).toEqual({ url: map('a'), time: undefined })
  })

  it('comes back for the entries after it, and a new choice goes along', async () => {
    await open(map('a'))
    await choose(time)
    await goTo(map('b'))
    await follow()
    await goTo(map('c'))
    await choose(later)
    await goTo(map('d'))
    await go(-1)
    expect(state()).toEqual({ url: `${map('c')}?time=${later}`, time: later })
    // Back to an entry from before: the new choice, not the former one
    await go(-2)
    expect(state()).toEqual({ url: `${map('a')}?time=${later}`, time: later })
  })

  it('keeps the time of an entry after it, also with a newer choice', async () => {
    const newest = '2026-12-25T09:00:00.000Z'
    await open(map('a'))
    await choose(time)
    await goTo(map('b'))
    await follow()
    await choose(later)
    await goTo(map('c'))
    await choose(newest)
    await go(-1)
    expect(state()).toEqual({ url: `${map('b')}?time=${later}`, time: later })
  })

  // Back from another page to an entry of before: the app loads anew there
  it('is not in the address of an entry that the app loads on', async () => {
    await open(map('a'))
    await choose(time)
    app!.unmount()
    // As after following on a later entry
    forgetFormerTimes()
    chosenTime.value = undefined
    await open()
    expect(state()).toEqual({ url: map('a'), time: undefined })
  })

  it('is not in an entry that was left before the URL had lost it', async () => {
    await open(map('a'))
    await choose(time)
    display.doFollowNow.value = true
    await goTo(map('b'))
    await go(-1)
    expect(state()).toEqual({ url: map('a'), time: undefined })
  })

  it('goes from the address of a display without a slider as well', async () => {
    await open(`${charts}?time=${time}`)
    await goTo(map('b'))
    await follow()
    await go(-1)
    expect(router.currentRoute.value.fullPath).toBe(charts)
    expect(chosenTime.value).toBeUndefined()
  })

  it('is in the address after a reload, and of a link that is opened', async () => {
    await open(map('a'))
    await choose(time)
    await follow()
    await choose(later)
    // A reload: the app starts again on the same entry
    app!.unmount()
    chosenTime.value = undefined
    await open()
    expect(state()).toEqual({ url: `${map('a')}?time=${later}`, time: later })

    await goTo(`${map('b')}?time=${time}`)
    expect(state()).toEqual({ url: `${map('b')}?time=${time}`, time })
  })

  it('keeps the other parts of the address', async () => {
    const query = 'dashboard=south&dashboard=overview'
    await open(`${map('a')}?${query}&time=${time}#top`)
    await follow()
    await choose(later)
    await follow()
    await goTo(map('b'))
    await go(-1)
    expect(router.currentRoute.value.fullPath).toBe(`${map('a')}?${query}#top`)
  })

  it('counts only the current time that the user follows', async () => {
    const set = vi.spyOn(Storage.prototype, 'setItem')
    await open(map('a'))
    await choose(time)
    await goTo(map('b'))
    await go(-1)
    expect(set).not.toHaveBeenCalled()
    set.mockRestore()
  })
})

describe('frames of playing', () => {
  let app: App | undefined
  let display: DisplayTime

  async function open(path: string) {
    const router = createRouter({
      history: createWebHistory(),
      routes: [
        {
          path: '/:path(.*)*',
          component: defineComponent({
            setup() {
              display = useDisplayTime(true)
              return () => null
            },
          }),
        },
      ],
    })
    await router.push(path)
    app = createApp({ render: () => h(RouterView) })
    app.use(router)
    app.mount(document.createElement('div'))
    await tick()
    return router
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve))

  /** As the slider does it when it plays */
  async function play(frame: string) {
    display.requestedDate.value = undefined
    display.doFollowNow.value = false
    display.isHeld.value = false
    display.isBusy.value = true
    display.selectedDate.value = new Date(frame)
    await tick()
  }

  beforeEach(() => (chosenTime.value = undefined))
  afterEach(() => app?.unmount())

  it('are not chosen, the time chosen before stays', async () => {
    await open(`/map?time=${time}`)
    await play(later)
    expect(chosenTime.value).toBe(time)
    // A slider that goes while it plays
    display.dropPlayedTime()
    display.isBusy.value = false
    await tick()
    expect(chosenTime.value).toBe(time)
    expect(display.requestedDate.value).toEqual(new Date(time))
    expect(display.doFollowNow.value).toBe(false)
  })

  it('are not chosen while now was followed, which goes on', async () => {
    await open('/map')
    await play(later)
    expect(chosenTime.value).toBeUndefined()
    display.dropPlayedTime()
    display.isBusy.value = false
    await tick()
    expect(chosenTime.value).toBeUndefined()
    expect(display.doFollowNow.value).toBe(true)
  })

  it('make the shown time the chosen one when playing is paused', async () => {
    await open('/map')
    await play(later)
    display.isBusy.value = false
    await tick()
    expect(chosenTime.value).toBe(later)
  })

  it('a time that is held is not chosen, until the user chooses one', async () => {
    await open('/map')
    display.isHeld.value = true
    display.doFollowNow.value = false
    display.selectedDate.value = new Date(time)
    await tick()
    expect(chosenTime.value).toBeUndefined()
    display.isHeld.value = false
    await tick()
    expect(chosenTime.value).toBe(time)
  })
})
