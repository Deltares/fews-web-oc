// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { createPinia } from 'pinia'
import {
  createMemoryHistory,
  createRouter,
  createWebHistory,
  RouterView,
  type RouterHistory,
} from 'vue-router'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import UnsavedChangesGuard from '@/components/reports/UnsavedChangesGuard.vue'
import { useOpenFullDisplay } from '@/services/useFullDisplay'

const time = '2026-12-25T05:00:00.000Z'
const later = '2026-12-25T07:00:00.000Z'
const dashboard = '/topology/main/node/overview/dashboard'
const fullDisplay = '/topology/main/node/rivers/dynamicreport'
const node = {
  id: 'rivers',
  name: 'Rivers',
  dynamicReportDisplay: { id: 'report' },
} as TopologyNode

/**
 * A dashboard with a dynamic report panel that can have edits, as the
 * workspace of the report has them: the guard asks before they are lost and
 * forgets them when the user leaves.
 */
async function mountDashboard(
  path = dashboard,
  options: {
    history?: RouterHistory
    /** How long the guard of the app takes for each navigation, in ms */
    slowMs?: number
  } = {},
) {
  const hasEdits = ref(false)
  let guard!: InstanceType<typeof UnsavedChangesGuard>
  let open!: (time?: string) => Promise<void>
  const questions = vi.fn()
  const Dashboard = defineComponent({
    setup() {
      const openFullDisplay = useOpenFullDisplay()
      open = (requestTime) =>
        openFullDisplay({
          panel: { component: 'dynamic-report-display', node },
          time: requestTime,
        })
      return () =>
        h(UnsavedChangesGuard, {
          ref: (instance) => {
            if (instance) guard = instance as typeof guard
          },
          when: hasEdits.value,
          guardLeave: true,
          onConfirm: questions,
        })
    },
  })
  const nodePath = '/topology/:topologyId/node/:nodeId+'
  const router = createRouter({
    history: options.history ?? createMemoryHistory(),
    routes: [
      { path: '/other', component: { render: () => null } },
      {
        path: `${nodePath}/dashboard`,
        name: 'TopologyDashboard',
        component: Dashboard,
      },
      {
        path: `${nodePath}/dynamicreport`,
        name: 'TopologyDynamicReports',
        component: { render: () => null },
      },
    ],
  })
  // The page before the dashboard, for the back button of the browser
  await router.push('/other')
  await router.push(path)
  const guardRuns = vi.fn()
  if (options.slowMs) {
    const slowMs = options.slowMs
    router.beforeEach(() => {
      guardRuns()
      return new Promise<void>((resolve) => setTimeout(resolve, slowMs))
    })
  }
  const app = createApp({ render: () => h(RouterView) })
  app.use(createPinia())
  app.use(router)
  app.mount(document.createElement('div'))
  await nextTick()
  const url = () => router.currentRoute.value.fullPath
  const leave = () => {
    hasEdits.value = false
    return nextTick().then(() => guard.allowNavigation())
  }
  return {
    hasEdits,
    questions,
    guardRuns,
    router,
    url,
    open: (requestTime?: string) => open(requestTime),
    cancel: () => guard.cancelNavigation(),
    leave,
    app,
  }
}

const asked = (questions: ReturnType<typeof vi.fn>) =>
  vi.waitFor(() => expect(questions).toHaveBeenCalled())

describe('opening the full display of a dashboard panel', () => {
  it('takes the time along, and the back button returns to that time', async () => {
    const { open, router, url, questions, app } = await mountDashboard()
    await open(time)
    expect(url()).toBe(`${fullDisplay}?dashboard=overview&time=${time}`)
    expect(questions).not.toHaveBeenCalled()

    router.back()
    await vi.waitFor(() => expect(url()).toBe(`${dashboard}?time=${time}`))
    app.unmount()
  })

  it('writes no time into the URL of the dashboard when the user stays', async () => {
    const { open, hasEdits, questions, cancel, url, app } =
      await mountDashboard()
    hasEdits.value = true
    await nextTick()

    const opening = open(time)
    await asked(questions)
    // While the question is open the URL is as it was
    expect(url()).toBe(dashboard)
    cancel()
    await opening
    expect(url()).toBe(dashboard)
    expect(questions).toHaveBeenCalledTimes(1)
    app.unmount()
  })

  it('asks once when the user leaves, and the back button returns to that time', async () => {
    const { open, hasEdits, questions, leave, router, url, app } =
      await mountDashboard()
    hasEdits.value = true
    await nextTick()

    const opening = open(time)
    await asked(questions)
    expect(url()).toBe(dashboard)
    await leave()
    await opening
    expect(url()).toBe(`${fullDisplay}?dashboard=overview&time=${time}`)
    expect(questions).toHaveBeenCalledTimes(1)

    router.back()
    await vi.waitFor(() => expect(url()).toBe(`${dashboard}?time=${time}`))
    app.unmount()
  })

  it('removes a time from the URL of a dashboard that follows the current time again, only when the user leaves', async () => {
    const { open, hasEdits, questions, cancel, leave, router, url, app } =
      await mountDashboard(`${dashboard}?time=${time}`)
    hasEdits.value = true
    await nextTick()

    const staying = open(undefined)
    await asked(questions)
    cancel()
    await staying
    expect(url()).toBe(`${dashboard}?time=${time}`)

    hasEdits.value = true
    await nextTick()
    const leaving = open(undefined)
    await vi.waitFor(() => expect(questions).toHaveBeenCalledTimes(2))
    await leave()
    await leaving
    expect(url()).toBe(`${fullDisplay}?dashboard=overview`)
    router.back()
    await vi.waitFor(() => expect(url()).toBe(dashboard))
    app.unmount()
  })

  it('needs no extra step when the URL of the dashboard is right already', async () => {
    const { open, router, url, app } = await mountDashboard(
      `${dashboard}?time=${time}`,
    )
    const navigations = vi.fn()
    router.afterEach(navigations)
    await open(time)
    expect(url()).toBe(`${fullDisplay}?dashboard=overview&time=${time}`)
    expect(navigations).toHaveBeenCalledTimes(1)
    app.unmount()
  })

  it('goes on after the back button of the browser was pressed while the question was open', async () => {
    const { open, hasEdits, questions, cancel, leave, router, url, app } =
      await mountDashboard()
    hasEdits.value = true
    await nextTick()

    void open(time)
    await asked(questions)
    // The back button asks as well, and the user stays
    router.back()
    await vi.waitFor(() => expect(questions).toHaveBeenCalledTimes(2))
    cancel()
    await vi.waitFor(() => expect(url()).toBe(dashboard))

    // Still with the edits, and the full display still opens
    const opening = open(time)
    await vi.waitFor(() => expect(questions).toHaveBeenCalledTimes(3))
    await leave()
    await opening
    expect(url()).toBe(`${fullDisplay}?dashboard=overview&time=${time}`)

    // Nothing is left behind that refuses the next visit
    router.back()
    await vi.waitFor(() => expect(url()).toBe(`${dashboard}?time=${time}`))
    await open(time)
    expect(url()).toBe(`${fullDisplay}?dashboard=overview&time=${time}`)
    app.unmount()
  })

  it('opens once when it is asked for again while the question is open', async () => {
    const { open, hasEdits, questions, leave, router, url, app } =
      await mountDashboard()
    hasEdits.value = true
    await nextTick()

    void open(time)
    await asked(questions)
    const again = open(later)
    await vi.waitFor(() => expect(questions).toHaveBeenCalledTimes(2))
    expect(url()).toBe(dashboard)
    await leave()
    await again
    // The time of the request that went through
    expect(url()).toBe(`${fullDisplay}?dashboard=overview&time=${later}`)
    router.back()
    await vi.waitFor(() => expect(url()).toBe(`${dashboard}?time=${later}`))
    app.unmount()
  })

  describe('with a guard of the app that takes its time', () => {
    afterEach(() => vi.useRealTimers())

    it('is one navigation, with one run of that guard', async () => {
      const { open, guardRuns, url, app } = await mountDashboard(dashboard, {
        slowMs: 50,
      })
      vi.useFakeTimers()
      const opening = open(time)
      await vi.advanceTimersByTimeAsync(60)
      await opening
      expect(url()).toBe(`${fullDisplay}?dashboard=overview&time=${time}`)
      expect(guardRuns).toHaveBeenCalledTimes(1)
      app.unmount()
    })

    it.each([25, 75, 125])(
      'a link that is clicked after %i ms wins',
      async (clickedAt) => {
        const { open, router, url, app } = await mountDashboard(dashboard, {
          slowMs: 50,
        })
        vi.useFakeTimers()
        const opening = open(time)
        await vi.advanceTimersByTimeAsync(clickedAt)
        const link = router.push('/other?from=link')
        await vi.advanceTimersByTimeAsync(500)
        await Promise.all([opening, link])
        expect(url()).toBe('/other?from=link')
        app.unmount()
      },
    )

    it('writes no time when a link is clicked before the guards have agreed', async () => {
      const { open, router, url, app } = await mountDashboard(dashboard, {
        slowMs: 50,
      })
      vi.useFakeTimers()
      const opening = open(time)
      await vi.advanceTimersByTimeAsync(25)
      const link = router.push('/other?from=link')
      await vi.advanceTimersByTimeAsync(500)
      await Promise.all([opening, link])
      router.back()
      await vi.advanceTimersByTimeAsync(500)
      expect(url()).toBe(dashboard)
      app.unmount()
    })
  })

  it('keeps the history entry of the dashboard whole, in the history of a browser', async () => {
    globalThis.history.replaceState(null, '', '/')
    const { open, router, url, app } = await mountDashboard(dashboard, {
      history: createWebHistory(),
    })
    const before = { ...globalThis.history.state }
    globalThis.scrollTo = () => undefined
    await open(time)
    expect(url()).toBe(`${fullDisplay}?dashboard=overview&time=${time}`)
    expect(globalThis.history.state).toMatchObject({
      back: `${dashboard}?time=${time}`,
      current: `${fullDisplay}?dashboard=overview&time=${time}`,
      position: before.position + 1,
    })

    router.back()
    await vi.waitFor(() => expect(url()).toBe(`${dashboard}?time=${time}`))
    expect(globalThis.location.pathname + globalThis.location.search).toBe(
      `${dashboard}?time=${time}`,
    )
    // The entry is the one that was there: its place, its neighbours and
    // its scroll position
    expect(globalThis.history.state).toMatchObject({
      back: before.back,
      current: `${dashboard}?time=${time}`,
      forward: `${fullDisplay}?dashboard=overview&time=${time}`,
      position: before.position,
    })
    const corrected = { ...globalThis.history.state }

    // The same as a navigation that had nothing to correct leaves behind
    await open(time)
    router.back()
    await vi.waitFor(() => expect(url()).toBe(`${dashboard}?time=${time}`))
    expect(corrected).toEqual(globalThis.history.state)
    app.unmount()
  })

  for (const backFirst of [false, true]) {
    it(`leaves the address of the full display alone when the browser goes forward to it while the question is open${backFirst ? ', after back and Cancel' : ''}`, async () => {
      globalThis.history.replaceState(null, '', '/')
      globalThis.scrollTo = () => undefined
      const { open, hasEdits, questions, cancel, leave, router, url, app } =
        await mountDashboard(dashboard, { history: createWebHistory() })
      const address = () =>
        globalThis.location.pathname + globalThis.location.search
      const target = `${fullDisplay}?dashboard=overview&time=${time}`
      await open(time)
      router.back()
      await vi.waitFor(() => expect(url()).toBe(`${dashboard}?time=${time}`))
      // The dashboard follows the current time again: no time in its URL,
      // and the full display is still the next entry of the history
      await router.replace(dashboard)
      hasEdits.value = true
      await nextTick()

      void open(time)
      await asked(questions)
      if (backFirst) {
        router.back()
        await vi.waitFor(() => expect(questions).toHaveBeenCalledTimes(2))
        cancel()
        await vi.waitFor(() => expect(address()).toBe(dashboard))
      }
      // The forward button asks as well, and the user leaves
      router.forward()
      await vi.waitFor(() =>
        expect(questions).toHaveBeenCalledTimes(backFirst ? 3 : 2),
      )
      await leave()
      await vi.waitFor(() => expect(url()).toBe(target))
      // A reload opens what is shown
      expect(address()).toBe(target)
      expect(globalThis.history.state.current).toBe(target)
      app.unmount()
    })
  }
})
