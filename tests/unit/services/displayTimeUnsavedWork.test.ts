// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import UnsavedChangesGuard from '@/components/reports/UnsavedChangesGuard.vue'
import { useDisplayTime, type DisplayTime } from '@/services/useDisplayTime'

const time = '2026-12-25T05:00:00.000Z'
const later = '2026-12-25T07:00:00.000Z'

/**
 * A full display with a time slider and a report with edits, as the dynamic
 * report display has them: the time of the display in the URL, and the guard
 * that asks before the edits are lost.
 */
async function mountDisplay() {
  let display!: DisplayTime
  let guard!: InstanceType<typeof UnsavedChangesGuard>
  const questions = vi.fn()
  const Display = defineComponent({
    setup() {
      display = useDisplayTime(true)
      return () =>
        h(UnsavedChangesGuard, {
          ref: (instance) => {
            if (instance) guard = instance as typeof guard
          },
          when: true,
          guardLeave: true,
          onConfirm: questions,
        })
    },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/report', component: Display },
      { path: '/dashboard', component: { render: () => null } },
    ],
  })
  await router.push(`/report?dashboard=overview&time=${time}`)
  const app = createApp({ render: () => h(RouterView) })
  app.use(router)
  app.mount(document.createElement('div'))
  await nextTick()
  return { display, questions, router, guard: () => guard, app }
}

describe('a full display with unsaved report edits', () => {
  afterEach(() => vi.useRealTimers())

  it('does not ask when the time in the URL changes', async () => {
    const { display, questions, router, app } = await mountDisplay()
    vi.useFakeTimers()
    display.requestedDate.value = undefined
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(1000)
    expect(router.currentRoute.value.fullPath).toBe(
      `/report?dashboard=overview&time=${later}`,
    )
    expect(questions).not.toHaveBeenCalled()
    app.unmount()
  })

  it('asks once when the user leaves, and the URL update waits for the answer', async () => {
    const { display, questions, router, guard, app } = await mountDisplay()
    vi.useFakeTimers()
    // The way back to the dashboard
    const leaving = router.push(`/dashboard?time=${time}`)
    await vi.advanceTimersByTimeAsync(10)
    expect(questions).toHaveBeenCalledTimes(1)

    // The user stays: asked once, still in the display
    guard().cancelNavigation()
    expect(await leaving).toBeDefined()
    expect(router.currentRoute.value.path).toBe('/report')
    expect(questions).toHaveBeenCalledTimes(1)

    // A time choice afterwards is written to the URL, without a question
    display.requestedDate.value = undefined
    display.selectedDate.value = new Date(later)
    await vi.advanceTimersByTimeAsync(1000)
    expect(router.currentRoute.value.query.time).toBe(later)
    expect(questions).toHaveBeenCalledTimes(1)

    // The user leaves: asked once more, and the answer is followed
    const leavingAgain = router.push('/dashboard')
    await vi.advanceTimersByTimeAsync(10)
    expect(questions).toHaveBeenCalledTimes(2)
    guard().allowNavigation()
    expect(await leavingAgain).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/dashboard')
    expect(questions).toHaveBeenCalledTimes(2)
    app.unmount()
  })
})
