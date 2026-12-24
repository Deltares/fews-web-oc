// @vitest-environment jsdom
import { createPinia } from 'pinia'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, type App } from 'vue'
import { createI18n } from 'vue-i18n'

import TaskOverviewSidePanel from '@/components/sidepanel/TaskOverviewSidePanel.vue'
import en from '@/locales/en.json'
import { TaskStatus, type TaskRun } from '@/lib/taskruns'
import { useFailedTasksStore } from '@/stores/failedTasks'

// The requests of the panel itself
const panel = await vi.hoisted(async () => {
  const { ref, shallowRef } = await import('vue')
  return {
    allTaskRuns: shallowRef<unknown[]>([]),
    filteredTaskRuns: shallowRef<unknown[]>([]),
    lastUpdatedTimestamp: ref<number | null>(null),
    error: shallowRef<Error | null>(null),
    isLoading: ref(false),
    fetch: () => {},
    period: undefined as { value: object | null } | undefined,
  }
})
vi.mock('@/services/useTasksRuns', () => ({
  useTasksRuns: (period: { value: object | null }) => {
    panel.period = period
    return panel
  },
}))
const getTaskRuns = vi.hoisted(() => vi.fn())
vi.mock('@deltares/fews-pi-requests', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  PiWebserviceProvider: class {
    getTaskRuns = getTaskRuns
  },
}))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.com' },
}))
vi.mock('@/stores/availableWorkflows', () => ({
  useAvailableWorkflowsStore: () => ({
    workflowIds: ['a', 'b'],
    setPreferredWorkflowIds: () => {},
  }),
}))
vi.mock('@/stores/taskRunMonitor', () => ({
  useTaskRunMonitorStore: () => ({ isFollowed: () => false }),
}))
vi.mock('@/services/useCurrentUser', () => ({
  useCurrentUser: () => ({
    hasCurrentUser: () => false,
    isCurrentUser: () => false,
    preferredUsername: { value: '' },
  }),
}))
const empty = vi.hoisted(() => () => ({ default: { render: () => null } }))
vi.mock('@/components/tasks/CurrentUserFilterControl.vue', empty)
vi.mock('@/components/tasks/PeriodFilterControl.vue', empty)
vi.mock('@/components/tasks/TaskStatusFilterControl.vue', empty)
vi.mock('@/components/tasks/WorkflowFilterControl.vue', empty)
vi.mock('@/components/tasks/TaskRunSummary.vue', empty)
vi.mock('@/components/ui/virtual/UiVirtualList.vue', empty)

const failed = (taskRunId: string, workflowId: string) =>
  ({
    taskRunId,
    workflowId,
    status: TaskStatus.Failed,
    dispatchTimestamp: Date.now(),
  }) as TaskRun

let app: App
beforeEach(() => {
  vi.useFakeTimers()
  getTaskRuns.mockResolvedValue({ taskRuns: [] })
  panel.allTaskRuns.value = []
  panel.filteredTaskRuns.value = []
  panel.lastUpdatedTimestamp.value = null
  panel.error.value = null
})
afterEach(() => {
  app.unmount()
  localStorage.clear()
  vi.useRealTimers()
  vi.resetAllMocks()
})

/** The button subscribes, then the panel mounts, as with `?sidePanel=` */
function mount() {
  const pinia = createPinia()
  let store!: ReturnType<typeof useFailedTasksStore>
  app = createApp(
    defineComponent({
      setup() {
        store = useFailedTasksStore()
        store.subscribe(60_000)
        return () => h(TaskOverviewSidePanel)
      },
    }),
  )
  app.use(pinia)
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  app.mount(document.createElement('div'))
  return store
}

async function respond(all: TaskRun[], shown: TaskRun[]) {
  panel.allTaskRuns.value = all
  panel.filteredTaskRuns.value = shown
  panel.lastUpdatedTimestamp.value = Date.now()
  await nextTick()
}

test('marks only the failed runs that it shows as seen', async () => {
  const store = mount()
  const [a, b] = [failed('1', 'a'), failed('2', 'b')]
  await respond([a, b], [a])
  expect(store.failedRuns).toHaveLength(2)
  expect(store.allSeen()).toBe(false)

  await respond([a, b], [a, b])
  expect(store.allSeen()).toBe(true)
})

test('requests once at startup', async () => {
  mount()
  await vi.advanceTimersByTimeAsync(1000)
  expect(getTaskRuns).not.toHaveBeenCalled()
})

test('a success with a short period ends "not available"', async () => {
  const store = mount()
  panel.period!.value = { startOffsetSeconds: -3600, endOffsetSeconds: 0 }
  panel.error.value = new Error('offline')
  await nextTick()
  expect(store.failure).toBeDefined()

  await respond([], [])
  expect(store.failure).toBeUndefined()
})
