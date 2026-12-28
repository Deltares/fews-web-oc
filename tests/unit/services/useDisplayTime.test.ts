// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  onScopeDispose,
  type App,
} from 'vue'
import {
  createMemoryHistory,
  createRouter,
  RouterView,
  type Router,
} from 'vue-router'
import {
  chosenTime,
  useDisplayTime,
  useTimeOfAddress,
  type DisplayTime,
} from '@/services/useDisplayTime'

const time = '2026-12-25T05:00:00.000Z'
const later = '2026-12-25T07:00:00.000Z'
const slowMs = 1000

/** A display; a link beside it takes the chosen time along */
async function mountDisplay(
  path: string | undefined,
  ownsTime = true,
  fallbackDate?: Date,
) {
  let display!: DisplayTime
  const Display = defineComponent({
    setup() {
      display = useDisplayTime(ownsTime, fallbackDate)
      return () => null
    },
  })
  const app = createApp({
    setup: () => {
      if (path !== undefined) useTimeOfAddress()
    },
    render: () => h(Display),
  })
  let router: Router | undefined
  if (path !== undefined) {
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          // A page that takes its time to load
          path: '/slow',
          component: { render: () => null },
          beforeEnter: () =>
            new Promise<void>((resolve) => setTimeout(resolve, slowMs)),
        },
        {
          // A page the user is asked not to go to, and stays
          path: '/refused',
          component: { render: () => null },
          beforeEnter: () =>
            new Promise<boolean>((resolve) =>
              setTimeout(() => resolve(false), slowMs),
            ),
        },
        {
          // A page that sends the user back to where they are
          path: '/back-again',
          component: { render: () => null },
          beforeEnter: (_to, from) => from.fullPath,
        },
        {
          // A display of a node, as in the app: the view is used again for
          // the next node
          path: '/topology/:topologyId/node/:nodeId+/:display(map|dashboard|dynamicreport|ssd)/:rest*',
          component: { render: () => null },
        },
        { path: '/:path(.*)*', component: { render: () => null } },
      ],
    })
    await router.push(path)
    app.use(router)
  }
  app.mount(document.createElement('div'))
  return {
    display,
    linkTime: chosenTime,
    router: router!,
    unmount: () => app.unmount(),
  }
}

// It is there as long as the app is
beforeEach(() => (chosenTime.value = undefined))

describe('useDisplayTime', () => {
  it('follows the current time without a time in the URL', async () => {
    const { display, linkTime, unmount } = await mountDisplay('/map')
    expect(display.doFollowNow.value).toBe(true)
    expect(display.selectedDate.value).toBeUndefined()
    expect(linkTime.value).toBeUndefined()
    unmount()
  })

  it('starts at the time of the URL and does not follow then', async () => {
    const { display, linkTime, unmount } = await mountDisplay(
      `/map?time=${time}`,
    )
    expect(display.doFollowNow.value).toBe(false)
    expect(display.selectedDate.value).toEqual(new Date(time))
    expect(display.requestedDate.value).toEqual(new Date(time))
    expect(linkTime.value).toBe(time)
    unmount()
  })

  it('ignores a time in the URL that is none', async () => {
    const fallback = new Date('2026-01-01T00:00:00Z')
    const { display, unmount } = await mountDisplay(
      '/map?time=soon',
      true,
      fallback,
    )
    expect(display.doFollowNow.value).toBe(true)
    expect(display.selectedDate.value).toEqual(fallback)
    unmount()
  })

  it('gives links the time that is chosen in the display', async () => {
    const { display, linkTime, unmount } = await mountDisplay(
      `/map?time=${time}`,
    )
    // The display shows the nearest date it has: links keep what was asked
    display.selectedDate.value = new Date('2026-12-25T06:00:00Z')
    await nextTick()
    expect(linkTime.value).toBe(time)
    // The user chooses a time, as the slider reports it
    display.requestedDate.value = undefined
    display.selectedDate.value = new Date('2026-12-25T07:00:00Z')
    await nextTick()
    expect(linkTime.value).toBe('2026-12-25T07:00:00.000Z')
    // Following the current time is passed on as no time
    display.doFollowNow.value = true
    await nextTick()
    expect(linkTime.value).toBeUndefined()
    unmount()
  })

  it('a display without a time of its own neither reads nor reports', async () => {
    const { display, linkTime, unmount } = await mountDisplay(
      `/series?time=${time}`,
      false,
    )
    expect(display.doFollowNow.value).toBe(true)
    expect(display.selectedDate.value).toBeUndefined()
    // The link passes on the time the display was opened with
    expect(linkTime.value).toBe(time)
    unmount()
  })

  it('works without a router', async () => {
    const { display, linkTime, unmount } = await mountDisplay(undefined)
    expect(display.doFollowNow.value).toBe(true)
    display.doFollowNow.value = false
    display.selectedDate.value = new Date(time)
    await nextTick()
    expect(linkTime.value).toBe(time)
    unmount()
  })

  it('keeps the chosen time when the display is gone, until another has its own', async () => {
    const first = await mountDisplay(`/map?time=${time}`)
    const second = await mountDisplay('/map?time=2026-12-25T09:00:00.000Z')
    first.unmount()
    expect(second.linkTime.value).toBe('2026-12-25T09:00:00.000Z')
    second.unmount()
    const none = await mountDisplay('/series', false)
    expect(none.linkTime.value).toBe('2026-12-25T09:00:00.000Z')
    none.unmount()
    const next = await mountDisplay('/map')
    expect(next.display.requestedDate.value).toEqual(
      new Date('2026-12-25T09:00:00.000Z'),
    )
    next.unmount()
  })
})

describe('the time in the URL', () => {
  afterEach(() => vi.useRealTimers())

  /** A display at a time from the URL, where the user then chooses another */
  async function chooseLater(path = `/map?time=${time}`) {
    const mounted = await mountDisplay(path)
    vi.useFakeTimers()
    mounted.display.requestedDate.value = undefined
    mounted.display.selectedDate.value = new Date(later)
    await nextTick()
    return mounted
  }
  const url = (router: Router) => router.currentRoute.value.fullPath

  it('gets the chosen time when the slider rests', async () => {
    const { router, unmount } = await chooseLater()
    await vi.advanceTimersByTimeAsync(399)
    expect(router.currentRoute.value.query.time).toBe(time)
    await vi.advanceTimersByTimeAsync(10)
    expect(router.currentRoute.value.query.time).toBe(later)
    unmount()
  })

  it('gets the chosen time when it had none, and none while following', async () => {
    const { display, router, unmount } = await chooseLater('/map?period=x#top')
    // The current time that is followed
    await vi.advanceTimersByTimeAsync(1000)
    expect(url(router)).toBe('/map?period=x#top')

    display.doFollowNow.value = false
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe(`/map?period=x&time=${later}#top`)

    display.doFollowNow.value = true
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe('/map?period=x#top')
    unmount()
  })

  it('gets no time that the user did not choose, as for a run', async () => {
    const { display, linkTime, router, unmount } = await mountDisplay('/map')
    vi.useFakeTimers()
    display.selectedDate.value = new Date(time)
    display.holdTime()
    expect(display.doFollowNow.value).toBe(false)
    // The run has other dates
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(1000)
    expect(url(router)).toBe('/map')
    // Nor does the link back to a dashboard
    expect(linkTime.value).toBeUndefined()

    display.chooseTime()
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe(`/map?time=${later}`)
    expect(linkTime.value).toBe(later)
    // A time that is chosen stays chosen with a run
    display.holdTime()
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe(`/map?time=${later}`)
    expect(linkTime.value).toBe(later)
    unmount()
  })

  it('goes back to a dashboard that had a time, also with a run', async () => {
    const { display, linkTime, unmount } = await mountDisplay(
      `/map?dashboard=overview&time=${time}`,
    )
    display.holdTime()
    await nextTick()
    expect(linkTime.value).toBe(time)
    unmount()
  })

  it('gets no time while the slider plays or is dragged', async () => {
    const { display, router, unmount } = await mountDisplay('/map')
    vi.useFakeTimers()
    display.isBusy.value = true
    display.doFollowNow.value = false
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(2000)
    expect(url(router)).toBe('/map')
    display.isBusy.value = false
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe(`/map?time=${later}`)
    unmount()
  })

  it('does not cancel a navigation of the user to a slow page', async () => {
    const { router, unmount } = await chooseLater()
    // Within the rest of the slider the user clicks a link
    await vi.advanceTimersByTimeAsync(100)
    const navigation = router.push('/slow')
    // The slider has rested; the page is still loading
    await vi.advanceTimersByTimeAsync(600)
    expect(router.currentRoute.value.query.time).toBe(time)
    await vi.advanceTimersByTimeAsync(slowMs)
    expect(await navigation).toBeUndefined()
    expect(url(router)).toBe('/slow')
    unmount()
  })

  it('does not cancel a navigation that starts after the slider rested', async () => {
    const { display, router, unmount } = await chooseLater()
    await vi.advanceTimersByTimeAsync(500)
    expect(router.currentRoute.value.query.time).toBe(later)
    const navigation = router.push('/slow')
    await vi.advanceTimersByTimeAsync(100)
    display.selectedDate.value = new Date('2026-12-25T08:00:00Z')
    await vi.advanceTimersByTimeAsync(slowMs)
    expect(await navigation).toBeUndefined()
    expect(url(router)).toBe('/slow')
    unmount()
  })

  it('gets the time afterwards when the user stays', async () => {
    const { router, unmount } = await chooseLater()
    await vi.advanceTimersByTimeAsync(100)
    const navigation = router.push('/refused')
    await vi.advanceTimersByTimeAsync(600)
    expect(router.currentRoute.value.query.time).toBe(time)
    await vi.advanceTimersByTimeAsync(slowMs)
    expect(await navigation).toBeDefined()
    expect(url(router)).toBe(`/map?time=${later}`)
    unmount()
  })

  it('gets the time after a redirect back to where the user is', async () => {
    const { display, router, unmount } = await chooseLater()
    await vi.advanceTimersByTimeAsync(100)
    await router.push('/back-again')
    expect(url(router)).toBe(`/map?time=${time}`)
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe(`/map?time=${later}`)
    // And the updates after it
    display.selectedDate.value = new Date('2026-12-25T08:00:00Z')
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe('/map?time=2026-12-25T08:00:00.000Z')
    unmount()
  })

  // The write is under way while the user chooses the next time
  it('keeps the newest time for other displays when an older one arrives in the URL', async () => {
    const { display, linkTime, router, unmount } = await chooseLater()
    router.beforeEach(
      () => new Promise<void>((resolve) => setTimeout(resolve, slowMs)),
    )
    const newest = '2026-12-25T08:00:00.000Z'
    // The write of `later` starts after the rest, and arrives a second on
    await vi.advanceTimersByTimeAsync(1200)
    display.selectedDate.value = new Date(newest)
    await vi.advanceTimersByTimeAsync(250)
    expect(url(router)).toBe(`/map?time=${later}`)
    expect(linkTime.value).toBe(newest)
    unmount()
  })

  it('is taken over when the browser goes back within the display', async () => {
    const { display, router, unmount } = await mountDisplay(`/map?time=${time}`)
    // The user clicks a location: another entry, the same display
    await router.push(`/map/location/a?time=${time}`)
    vi.useFakeTimers()
    display.requestedDate.value = undefined
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe(`/map/location/a?time=${later}`)

    router.back()
    await vi.advanceTimersByTimeAsync(1000)
    expect(url(router)).toBe(`/map?time=${time}`)
    expect(display.requestedDate.value).toEqual(new Date(time))
    expect(display.selectedDate.value).toEqual(new Date(time))
    expect(display.doFollowNow.value).toBe(false)

    // And forward again, to the time of that entry
    router.forward()
    await vi.advanceTimersByTimeAsync(1000)
    expect(url(router)).toBe(`/map/location/a?time=${later}`)
    expect(display.requestedDate.value).toEqual(new Date(later))
    unmount()
  })

  it('does not take its own update for a time from elsewhere', async () => {
    const { display, router, unmount } = await chooseLater()
    await vi.advanceTimersByTimeAsync(500)
    expect(router.currentRoute.value.query.time).toBe(later)
    // The choice of the user is not turned into a request
    expect(display.requestedDate.value).toBeUndefined()
    unmount()
  })
})

describe('another node in the same view', () => {
  const node = (id: string, display: string, rest = '') =>
    `/topology/main/node/${id}/${display}${rest}`
  // Each with what its own routes add within a node
  const displays = [
    { display: 'map', within: '/currents/location/buoy' },
    { display: 'dashboard', within: '' },
    { display: 'dynamicreport', within: '' },
    { display: 'ssd', within: '/pumps/object/pump-1' },
  ]

  for (const { display: name, within } of displays) {
    it(`takes the time of the URL along to the next node, ${name}`, async () => {
      const { display, linkTime, router, unmount } = await mountDisplay(
        `${node('a', name)}?time=${time}`,
      )
      const url = () => router.currentRoute.value.fullPath
      expect(display.doFollowNow.value).toBe(false)

      // The sidebar: another node, without a time
      await router.push(node('b', name))
      expect(display.doFollowNow.value).toBe(false)
      expect(display.selectedDate.value).toEqual(new Date(time))
      // As it was chosen, not as the nearest date there
      expect(display.requestedDate.value).toEqual(new Date(time))
      expect(linkTime.value).toBe(time)
      await vi.waitFor(() =>
        expect(url()).toBe(`${node('b', name)}?time=${time}`),
      )

      // One step back is the node before: the time made no entry of its own
      router.back()
      await vi.waitFor(() =>
        expect(url()).toBe(`${node('a', name)}?time=${time}`),
      )
      expect(display.selectedDate.value).toEqual(new Date(time))
      router.forward()
      await vi.waitFor(() =>
        expect(url()).toBe(`${node('b', name)}?time=${time}`),
      )
      expect(display.selectedDate.value).toEqual(new Date(time))
      expect(display.doFollowNow.value).toBe(false)
      unmount()
    })

    it(`keeps the time when it disappears from the URL on the same node, ${name}`, async () => {
      const { display, router, unmount } = await mountDisplay(
        `${node('a', name)}?time=${time}`,
      )
      await router.push(node('a', name, within))
      expect(display.requestedDate.value).toEqual(new Date(time))
      expect(display.doFollowNow.value).toBe(false)
      unmount()
    })
  }

  it('takes over the time of the other node when its URL has one', async () => {
    const { display, router, unmount } = await mountDisplay(
      `${node('a', 'map')}?time=${time}`,
    )
    await router.push(`${node('b', 'map')}?time=${later}`)
    expect(display.requestedDate.value).toEqual(new Date(later))
    expect(display.doFollowNow.value).toBe(false)
    unmount()
  })

  it('keeps a time the user chose by hand, as without a time in the URL', async () => {
    const { display, router, unmount } = await mountDisplay(node('a', 'map'))
    display.doFollowNow.value = false
    display.selectedDate.value = new Date(later)
    await router.push(node('b', 'map'))
    expect(display.doFollowNow.value).toBe(false)
    expect(display.selectedDate.value).toEqual(new Date(later))
    unmount()
  })

  it('keeps a time chosen by hand through back and forward between nodes', async () => {
    const { display, router, unmount } = await mountDisplay(
      `${node('a', 'map')}?time=${time}`,
    )
    const url = () => router.currentRoute.value.fullPath
    vi.useFakeTimers()
    // The user chooses another time, and the URL follows
    display.requestedDate.value = undefined
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(`${node('a', 'map')}?time=${later}`)

    await router.push(node('b', 'map'))
    expect(display.doFollowNow.value).toBe(false)
    expect(display.selectedDate.value).toEqual(new Date(later))

    router.back()
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(`${node('a', 'map')}?time=${later}`)
    expect(display.requestedDate.value).toEqual(new Date(later))

    // Forward: still the time the user chose
    router.forward()
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toMatch(`${node('b', 'map')}?time=`)
    expect(display.doFollowNow.value).toBe(false)
    expect(display.selectedDate.value).toEqual(new Date(later))
    vi.useRealTimers()
    unmount()
  })

  // Two maps with other time steps: `time` is on both, `later` only on the
  // first, as the slider of the second moves to the nearest date it has
  const snap = async (display: DisplayTime) => {
    display.selectedDate.value = new Date(time)
    await vi.advanceTimersByTimeAsync(500)
  }

  it('keeps a time chosen by hand through back and forward to a node that has other times', async () => {
    const { display, router, unmount } = await mountDisplay(
      `${node('a', 'map')}?time=${time}`,
    )
    const url = () => router.currentRoute.value.fullPath
    vi.useFakeTimers()
    display.requestedDate.value = undefined
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(`${node('a', 'map')}?time=${later}`)

    await router.push(node('b', 'map'))
    await snap(display)
    expect(display.doFollowNow.value).toBe(false)

    // The URL has the time that was chosen, not the nearest one of here
    expect(url()).toBe(`${node('b', 'map')}?time=${later}`)

    // Back: still the chosen time, which the slider goes to again
    router.back()
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(`${node('a', 'map')}?time=${later}`)
    expect(display.requestedDate.value).toEqual(new Date(later))

    router.forward()
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(`${node('b', 'map')}?time=${later}`)
    expect(display.doFollowNow.value).toBe(false)
    await router.push(node('c', 'map'))
    expect(display.doFollowNow.value).toBe(false)
    expect(display.requestedDate.value).toEqual(new Date(later))
    vi.useRealTimers()
    unmount()
  })

  it('keeps a time chosen by hand that a link took along, through back and on to a node without a time', async () => {
    const { display, linkTime, router, unmount } = await mountDisplay(
      node('a', 'map'),
    )
    vi.useFakeTimers()
    display.doFollowNow.value = false
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(500)
    // Links take the time along
    await router.push(`${node('b', 'map')}?time=${linkTime.value}`)
    await router.push(`${node('c', 'map')}?time=${linkTime.value}`)
    await snap(display)
    expect(router.currentRoute.value.query.time).toBe(later)

    router.back()
    await vi.advanceTimersByTimeAsync(500)
    await router.push(node('d', 'map'))
    expect(display.doFollowNow.value).toBe(false)
    expect(display.requestedDate.value).toEqual(new Date(later))
    vi.useRealTimers()
    unmount()
  })

  it('takes a time of a link along after the user chose another time before', async () => {
    const { display, router, unmount } = await mountDisplay(
      `${node('a', 'map')}?time=${time}`,
    )
    vi.useFakeTimers()
    display.requestedDate.value = undefined
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(500)
    // A link with a time nobody chose here
    const linked = '2026-12-25T11:00:00.000Z'
    await router.push(`${node('b', 'map')}?time=${linked}`)
    expect(display.requestedDate.value).toEqual(new Date(linked))
    await router.push(node('c', 'map'))
    expect(display.doFollowNow.value).toBe(false)
    expect(display.selectedDate.value).toEqual(new Date(linked))
    vi.useRealTimers()
    unmount()
  })

  it('takes the time of the URL along from a node that has no times', async () => {
    const { display, router, unmount } = await mountDisplay(
      `${node('a', 'map')}?time=${time}`,
    )
    // As a map without a time slider reports it
    display.selectedDate.value = undefined
    await router.push(node('b', 'map'))
    expect(display.selectedDate.value).toEqual(new Date(time))
    unmount()
  })

  it('takes a time of the URL along after a run was chosen, and not the time of the run', async () => {
    const { display, router, unmount } = await mountDisplay(node('a', 'map'))
    const url = () => router.currentRoute.value.fullPath
    vi.useFakeTimers()
    display.selectedDate.value = new Date(later)
    display.holdTime()
    // Another place on the map of the run
    await router.push(node('a', 'map', '/currents/location/buoy'))
    expect(display.doFollowNow.value).toBe(false)
    // The next map has nothing to do with the run
    await router.push(node('b', 'map'))
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(node('b', 'map'))
    expect(display.doFollowNow.value).toBe(true)

    await router.push(`${node('c', 'map')}?time=${time}`)
    await router.push(node('d', 'map'))
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(`${node('d', 'map')}?time=${time}`)
    vi.useRealTimers()
    unmount()
  })
})

describe('a chosen time, with and without a reload', () => {
  const map = (id: string) => `/topology/main/node/${id}/map`
  const charts = '/topology/main/node/a/series'
  let app: App | undefined

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    app?.unmount()
    app = undefined
    vi.useRealTimers()
  })

  /** Maps that share a view, and charts, which have no time slider */
  async function openMap(isReloaded: boolean) {
    let display!: DisplayTime
    const MapView = defineComponent({
      setup() {
        display = useDisplayTime(true)
        return () => null
      },
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/topology/:topologyId/node/:nodeId+/map', component: MapView },
        {
          path: '/topology/:topologyId/node/:nodeId+/series',
          component: { render: () => null },
        },
      ],
    })
    await router.push(isReloaded ? `${map('a')}?time=${time}` : map('a'))
    app = createApp({ render: () => h(RouterView) })
    app.use(router)
    app.mount(document.createElement('div'))
    if (!isReloaded) {
      display.doFollowNow.value = false
      display.selectedDate.value = new Date(time)
    }
    const rest = () => vi.advanceTimersByTimeAsync(500)
    await rest()
    return {
      router,
      rest,
      display: () => display,
      /** The address, and the time the map shows; undefined at now */
      state: () => ({
        url: router.currentRoute.value.fullPath,
        time: display.doFollowNow.value
          ? undefined
          : display.selectedDate.value?.toISOString(),
      }),
    }
  }

  for (const isReloaded of [false, true]) {
    const how = isReloaded ? 'after a reload' : 'without a reload'

    it(`goes along to the next map, and back and forward, ${how}`, async () => {
      const { router, rest, state } = await openMap(isReloaded)
      await router.push(map('b'))
      await rest()
      expect(state()).toEqual({ url: `${map('b')}?time=${time}`, time })
      router.back()
      await rest()
      expect(state()).toEqual({ url: `${map('a')}?time=${time}`, time })
      router.forward()
      await rest()
      expect(state()).toEqual({ url: `${map('b')}?time=${time}`, time })
    })

    it(`does not come back on another map after now, ${how}`, async () => {
      const { router, rest, display, state } = await openMap(isReloaded)
      await router.push(map('b'))
      await rest()
      // As the slider does it
      display().requestedDate.value = undefined
      display().doFollowNow.value = true
      await rest()
      expect(state()).toEqual({ url: map('b'), time: undefined })
      await router.push(map('c'))
      await rest()
      expect(state()).toEqual({ url: map('c'), time: undefined })
    })

    it(`gives way to the time in the address of the next map, ${how}`, async () => {
      const { router, rest, state } = await openMap(isReloaded)
      await router.push(`${map('b')}?time=${later}`)
      await rest()
      expect(state()).toEqual({ url: `${map('b')}?time=${later}`, time: later })
    })

    it(`by charts and back with the browser, and on to the next map, ${how}`, async () => {
      const { router, rest, state } = await openMap(isReloaded)
      await router.push(charts)
      await rest()
      expect(router.currentRoute.value.fullPath).toBe(charts)
      router.back()
      await rest()
      expect(state()).toEqual({ url: `${map('a')}?time=${time}`, time })
      await router.push(map('b'))
      await rest()
      expect(state()).toEqual({ url: `${map('b')}?time=${time}`, time })
    })
  }
})

describe('a chosen time in all displays', () => {
  const at = (display: string, id = 'a') =>
    `/topology/main/node/${id}/${display}`
  let app: App | undefined

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    app?.unmount()
    app = undefined
    vi.useRealTimers()
  })

  /** The app, where each display is a view of its own */
  async function openApp(path: string) {
    let display: DisplayTime | undefined
    const withSlider = () =>
      defineComponent({
        setup() {
          display = useDisplayTime(true)
          onScopeDispose(() => (display = undefined))
          return () => null
        },
      })
    const pathOf = (name: string) =>
      `/topology/:topologyId/node/:nodeId+/${name}`
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        ...['map', 'dashboard', 'dynamicreport', 'ssd'].map((name) => ({
          path: pathOf(name),
          component: withSlider(),
        })),
        ...['series', 'log', 'analysis'].map((name) => ({
          path: pathOf(name),
          component: { render: () => null },
        })),
      ],
    })
    await router.push(path)
    app = createApp({
      setup: () => useTimeOfAddress(),
      render: () => h(RouterView),
    })
    app.use(router)
    app.mount(document.createElement('div'))
    const rest = () => vi.advanceTimersByTimeAsync(500)
    await rest()
    const state = () => ({
      url: router.currentRoute.value.fullPath,
      time:
        !display || display.doFollowNow.value
          ? undefined
          : (
              display.requestedDate.value ?? display.selectedDate.value
            )?.toISOString(),
    })
    return {
      state,
      display: () => display!,
      goTo: async (path: string) => {
        await router.push(path)
        await rest()
        return state()
      },
      go: async (delta: number) => {
        router.go(delta)
        await rest()
        return state()
      },
      /** As the slider does it */
      choose: async (date: string) => {
        display!.requestedDate.value = undefined
        display!.doFollowNow.value = false
        display!.selectedDate.value = new Date(date)
        display!.chooseTime()
        await rest()
      },
      follow: async () => {
        display!.requestedDate.value = undefined
        display!.doFollowNow.value = true
        await rest()
      },
    }
  }

  const routes = [
    ['map', 'dashboard', 'map'],
    ['dashboard', 'map', 'dynamicreport'],
    ['dynamicreport', 'ssd', 'map'],
    ['ssd', 'dashboard', 'ssd'],
    ['map', 'series', 'map'],
    ['map', 'log', 'analysis', 'dashboard'],
  ]
  const hasSlider = (name: string) =>
    ['map', 'dashboard', 'dynamicreport', 'ssd'].includes(name)

  for (const [first, ...others] of routes) {
    it(`goes along: ${[first, ...others].join(' > ')}, and back`, async () => {
      const { goTo, go, choose, state } = await openApp(at(first))
      await choose(time)
      const visited = [state()]
      expect(visited[0]).toEqual({ url: `${at(first)}?time=${time}`, time })
      for (const [index, name] of others.entries()) {
        const id = `next-${index}`
        const shown = await goTo(at(name, id))
        // Without a time slider the address stays as it is
        expect(shown).toEqual(
          hasSlider(name)
            ? { url: `${at(name, id)}?time=${time}`, time }
            : { url: at(name, id), time: undefined },
        )
        visited.push(shown)
      }
      // No extra entries in the history
      for (const shown of visited.slice(0, -1).reverse()) {
        expect(await go(-1)).toEqual(shown)
      }
      for (const shown of visited.slice(1)) expect(await go(1)).toEqual(shown)
    })
  }

  it('ends everywhere when now is followed', async () => {
    const { goTo, choose, follow } = await openApp(at('map'))
    await choose(time)
    await goTo(at('dashboard'))
    await follow()
    for (const name of ['map', 'series', 'dynamicreport', 'ssd', 'dashboard']) {
      expect(await goTo(at(name))).toEqual({ url: at(name), time: undefined })
    }
  })

  it('goes along from the address, also of a display without a slider', async () => {
    const { goTo } = await openApp(`${at('series')}?time=${time}`)
    expect(await goTo(at('map'))).toEqual({
      url: `${at('map')}?time=${time}`,
      time,
    })
  })

  it('gives way to the time in the next address', async () => {
    const { goTo, choose } = await openApp(at('map'))
    await choose(time)
    const own = { url: `${at('dashboard')}?time=${later}`, time: later }
    expect(await goTo(own.url)).toEqual(own)
    expect((await goTo(at('map'))).time).toBe(later)
    await goTo(`${at('series')}?time=${time}`)
    expect((await goTo(at('map'))).time).toBe(time)
  })

  it('is the time of the user, not the nearest one of a display in between', async () => {
    const { display, goTo, choose } = await openApp(at('map'))
    await choose(later)
    await goTo(at('dashboard'))
    display().goToNearest([new Date('2026-12-25T00:00:00Z'), new Date(time)])
    await vi.advanceTimersByTimeAsync(500)
    expect(display().selectedDate.value).toEqual(new Date(time))
    expect(await goTo(at('map'))).toEqual({
      url: `${at('map')}?time=${later}`,
      time: later,
    })
  })

  it('stays with a run, that has other times', async () => {
    const { display, goTo, choose, state } = await openApp(at('map'))
    await choose(later)
    display().holdTime()
    display().goToNearest([new Date(time)])
    await vi.advanceTimersByTimeAsync(500)
    expect(state()).toEqual({ url: `${at('map')}?time=${later}`, time: later })
    expect((await goTo(at('dashboard'))).time).toBe(later)
  })

  it('is not the time of a run', async () => {
    const { display, goTo } = await openApp(at('map'))
    display().selectedDate.value = new Date(time)
    display().holdTime()
    await vi.advanceTimersByTimeAsync(500)
    expect(await goTo(at('dashboard'))).toEqual({
      url: at('dashboard'),
      time: undefined,
    })
  })

  it('is not that of a slider that has not yet reached the address', async () => {
    const { display, goTo, choose } = await openApp(at('map'))
    await choose(time)
    display().selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(100)
    // Before it is written to the address
    expect((await goTo(at('dashboard'))).time).toBe(later)
  })
})
