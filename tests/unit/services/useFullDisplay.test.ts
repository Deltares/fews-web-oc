// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import UnsavedChangesGuard from '@/components/reports/UnsavedChangesGuard.vue'
import { useOpenFullDisplay } from '@/services/useFullDisplay'

const time = '2026-12-25T05:00:00.000Z'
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
async function mountDashboard(path = dashboard) {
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
    history: createMemoryHistory(),
    routes: [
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
  await router.push(path)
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
})
