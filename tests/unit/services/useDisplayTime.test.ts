// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createApp, defineComponent, h, nextTick, type ComputedRef } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  useCurrentDisplayTime,
  useDisplayTime,
  type DisplayTime,
} from '@/services/useDisplayTime'

const time = '2026-12-25T05:00:00.000Z'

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
  if (path !== undefined) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    })
    await router.push(path)
    app.use(router)
  }
  app.mount(document.createElement('div'))
  return { display, linkTime, unmount: () => app.unmount() }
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
