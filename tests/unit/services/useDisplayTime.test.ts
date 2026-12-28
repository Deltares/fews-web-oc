// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { createApp, defineComponent, h, nextTick, type ComputedRef } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import {
  useCurrentDisplayTime,
  useDisplayTime,
  type DisplayTime,
} from '@/services/useDisplayTime'

const time = '2026-12-25T05:00:00.000Z'
const later = '2026-12-25T07:00:00.000Z'
const slowMs = 1000

/** A display, and a link beside it that takes the time of the display along */
async function mountDisplay(
  path: string | undefined,
  ownsTime = true,
  fallbackDate?: Date,
) {
  let display!: DisplayTime
  let linkTime!: ComputedRef<string | undefined>
  const Display = defineComponent({
    setup() {
      display = useDisplayTime(ownsTime, fallbackDate)
      return () => null
    },
  })
  const Link = defineComponent({
    setup() {
      linkTime = useCurrentDisplayTime()
      return () => null
    },
  })
  const app = createApp({ render: () => [h(Display), h(Link)] })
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
  return { display, linkTime, router: router!, unmount: () => app.unmount() }
}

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

  it('stops reporting when the display is gone, unless another took over', async () => {
    const first = await mountDisplay(`/map?time=${time}`)
    const second = await mountDisplay('/map?time=2026-12-25T09:00:00.000Z')
    first.unmount()
    expect(second.linkTime.value).toBe('2026-12-25T09:00:00.000Z')
    second.unmount()
    const none = await mountDisplay('/series', false)
    expect(none.linkTime.value).toBeUndefined()
    none.unmount()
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
    expect(linkTime.value).toBe(later)

    display.chooseTime()
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe(`/map?time=${later}`)
    // A time that is chosen stays chosen with a run
    display.holdTime()
    await vi.advanceTimersByTimeAsync(500)
    expect(url(router)).toBe(`/map?time=${later}`)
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
    it(`forgets the time of the URL and follows the current time again, ${name}`, async () => {
      const { display, linkTime, router, unmount } = await mountDisplay(
        `${node('a', name)}?time=${time}`,
      )
      expect(display.doFollowNow.value).toBe(false)

      // The sidebar: another node, without a time
      await router.push(node('b', name))
      expect(display.requestedDate.value).toBeUndefined()
      expect(display.doFollowNow.value).toBe(true)
      expect(linkTime.value).toBeUndefined()
      expect(router.currentRoute.value.query.time).toBeUndefined()

      // Back with the browser: the time of that entry again
      router.back()
      await vi.waitFor(() =>
        expect(router.currentRoute.value.fullPath).toBe(
          `${node('a', name)}?time=${time}`,
        ),
      )
      await vi.waitFor(() =>
        expect(display.requestedDate.value).toEqual(new Date(time)),
      )
      expect(display.doFollowNow.value).toBe(false)

      // And forward to the node without a time: forgotten again
      router.forward()
      await vi.waitFor(() =>
        expect(router.currentRoute.value.fullPath).toBe(node('b', name)),
      )
      await vi.waitFor(() => expect(display.doFollowNow.value).toBe(true))
      expect(display.requestedDate.value).toBeUndefined()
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

    // Back: the time of the URL is the time that is shown, not a request
    router.back()
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(`${node('a', 'map')}?time=${later}`)
    expect(display.requestedDate.value).toBeUndefined()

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

    // Back: the time of the URL, which is no longer the time that is shown
    router.back()
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toBe(`${node('a', 'map')}?time=${later}`)
    expect(display.selectedDate.value).toEqual(new Date(later))

    // Forward: still a time the user chose, not the current time
    router.forward()
    await vi.advanceTimersByTimeAsync(500)
    expect(url()).toMatch(`${node('b', 'map')}?time=`)
    expect(display.doFollowNow.value).toBe(false)
    expect(display.selectedDate.value).toEqual(new Date(time))
    await router.push(node('c', 'map'))
    expect(display.doFollowNow.value).toBe(false)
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
    expect(display.requestedDate.value).toBeUndefined()
    await router.push(`${node('c', 'map')}?time=${linkTime.value}`)
    await snap(display)
    expect(router.currentRoute.value.query.time).toBe(time)

    router.back()
    await vi.advanceTimersByTimeAsync(500)
    expect(display.selectedDate.value).toEqual(new Date(later))
    await router.push(node('d', 'map'))
    expect(display.doFollowNow.value).toBe(false)
    expect(display.requestedDate.value).toBeUndefined()
    vi.useRealTimers()
    unmount()
  })

  it('still forgets a time of a link after the user chose another time before', async () => {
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
    expect(display.doFollowNow.value).toBe(true)
    vi.useRealTimers()
    unmount()
  })
})
