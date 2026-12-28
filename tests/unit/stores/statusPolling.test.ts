// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import { nextTick } from 'vue'

import { useFailedTasksStore } from '@/stores/failedTasks'
import { useImportExportStatusStore } from '@/stores/importExportStatus'
import { TaskStatus, type TaskRun } from '@/lib/taskruns'

const provider = vi.hoisted(() => ({
  getImportStatus: vi.fn(),
  getExportStatus: vi.fn(),
  getTaskRuns: vi.fn(),
}))
vi.mock('@deltares/fews-pi-requests', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  PiWebserviceProvider: class {
    getImportStatus = provider.getImportStatus
    getExportStatus = provider.getExportStatus
    getTaskRuns = provider.getTaskRuns
  },
}))
const config = vi.hoisted(() => ({ url: 'https://example.com/a' }))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => config.url },
}))
const workflows = vi.hoisted(() => ({
  workflowIds: ['forecast'],
  failure: undefined as object | undefined,
  fetch: vi.fn(),
}))
vi.mock('@/stores/availableWorkflows', () => ({
  useAvailableWorkflowsStore: () => workflows,
}))

const httpError = (status: number) =>
  new Error('Fetch Error', { cause: new Response(null, { status }) })

function feed(dataFeed: string, filesFailedCount: number) {
  return { mcId: 'mc', dataFeed, directory: dataFeed, filesFailedCount }
}

function imports(...items: ReturnType<typeof feed>[]) {
  provider.getImportStatus.mockResolvedValue({ importStatus: items })
}

let visibility: DocumentVisibilityState

async function setVisibility(value: DocumentVisibilityState) {
  visibility = value
  document.dispatchEvent(new Event('visibilitychange'))
  await nextTick()
}

const settle = () => vi.advanceTimersByTimeAsync(0)
const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-03-01T12:00:00Z') })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visibility,
  )
  localStorage.clear()
  config.url = 'https://example.com/a'
  workflows.workflowIds = ['forecast']
  workflows.failure = undefined
  workflows.fetch.mockResolvedValue(undefined)
  imports()
  provider.getExportStatus.mockResolvedValue({ exportStatus: [] })
  provider.getTaskRuns.mockResolvedValue({ taskRuns: [] })
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

describe('polling import and export status', () => {
  test('requests only with subscribers, at the pace of the fastest', async () => {
    const store = useImportExportStatusStore()
    await wait(120)
    expect(provider.getImportStatus).not.toHaveBeenCalled()

    const stopButton = store.subscribe(['import'], 60_000)
    await settle()
    expect(provider.getImportStatus).toHaveBeenCalledTimes(1)
    expect(provider.getExportStatus).not.toHaveBeenCalled()

    // The panel: the data is recent, so no second request for the same
    const stopPanel = store.subscribe(['import'], 10_000)
    await settle()
    expect(provider.getImportStatus).toHaveBeenCalledTimes(1)
    await wait(30)
    expect(provider.getImportStatus).toHaveBeenCalledTimes(4)

    stopPanel()
    await wait(60)
    expect(provider.getImportStatus).toHaveBeenCalledTimes(5)

    stopButton()
    await wait(600)
    expect(provider.getImportStatus).toHaveBeenCalledTimes(5)
  })

  test('pauses while the page is hidden and catches up', async () => {
    useImportExportStatusStore().subscribe(['import'], 60_000)
    await settle()
    await setVisibility('hidden')
    await wait(600)
    expect(provider.getImportStatus).toHaveBeenCalledTimes(1)

    await setVisibility('visible')
    await settle()
    expect(provider.getImportStatus).toHaveBeenCalledTimes(2)
  })

  test('keeps the list of a source that fails, the other goes on', async () => {
    const store = useImportExportStatusStore()
    imports(feed('a', 1))
    store.subscribe(['import', 'export'], 60_000)
    await settle()

    provider.getImportStatus.mockRejectedValue(new Error('offline'))
    await wait(60)
    const since = Date.now()
    await wait(60)

    expect(store.statusItems.map((item) => item.dataFeed)).toEqual(['a'])
    expect(store.failures).toEqual({
      import: { since, refused: false, pending: false },
    })

    imports(feed('a', 1))
    await wait(60)
    expect(store.failures).toEqual({})
  })

  test.each([403, 404])('asks much less often after a %i', async (status) => {
    provider.getExportStatus.mockRejectedValue(httpError(status))
    const store = useImportExportStatusStore()
    store.subscribe(['import', 'export'], 60_000)
    await settle()
    expect(store.failures.export?.refused).toBe(true)

    await wait(29 * 60)
    expect(provider.getExportStatus).toHaveBeenCalledTimes(1)
    expect(provider.getImportStatus).toHaveBeenCalledTimes(30)
    await wait(2 * 60)
    expect(provider.getExportStatus).toHaveBeenCalledTimes(2)
  })

  test('a 404 after a success is a passing failure', async () => {
    const store = useImportExportStatusStore()
    store.subscribe(['import'], 60_000)
    await settle()
    provider.getImportStatus.mockRejectedValue(httpError(404))
    await wait(60)
    expect(store.failures.import?.refused).toBe(false)
    await wait(60)
    expect(provider.getImportStatus).toHaveBeenCalledTimes(3)
  })

  test('asks again at once for what was refused when retried', async () => {
    provider.getImportStatus.mockRejectedValue(httpError(403))
    const store = useImportExportStatusStore()
    store.subscribe(['import'], 60_000)
    await settle()
    imports()
    store.retry()
    await settle()
    expect(provider.getImportStatus).toHaveBeenCalledTimes(2)
    expect(store.failures).toEqual({})
  })

  test('tells about a 401 only when logging in does not solve it', async () => {
    provider.getImportStatus.mockRejectedValue(httpError(401))
    const store = useImportExportStatusStore()
    store.subscribe(['import'], 60_000)
    await wait(4 * 60)
    expect(store.failures.import).toMatchObject({
      refused: false,
      pending: true,
    })

    await wait(60)
    expect(store.failures.import?.pending).toBe(false)

    imports()
    await wait(60)
    expect(store.failures).toEqual({})
  })

  test('an empty response does not forget what was seen', async () => {
    const store = useImportExportStatusStore()
    const failed = () => store.failedKeys(['import'])
    imports(feed('a', 1))
    store.subscribe(['import'], 60_000)
    await settle()
    store.markSeen(failed())

    imports()
    await wait(60)
    imports(feed('a', 1))
    await wait(60)
    expect(failed()).toHaveLength(1)
    expect(store.allSeen(failed())).toBe(true)
  })

  test('does not share what was seen between web services', async () => {
    imports(feed('a', 1))
    const store = useImportExportStatusStore()
    store.subscribe(['import'], 60_000)
    await settle()
    store.markSeen(store.failedKeys(['import']))
    await nextTick()

    config.url = 'https://example.com/b'
    setActivePinia(createPinia())
    const other = useImportExportStatusStore()
    other.subscribe(['import'], 60_000)
    await settle()
    expect(other.allSeen(other.failedKeys(['import']))).toBe(false)
  })

  test('a seen failure stays seen until another one appears', async () => {
    const store = useImportExportStatusStore()
    const failed = () => store.failedKeys(['import'])
    imports(feed('a', 1), feed('b', 0))
    store.subscribe(['import'], 60_000)
    await settle()
    expect(store.allSeen(failed())).toBe(false)

    store.markSeen(failed())
    imports(feed('a', 7), feed('b', 0))
    await wait(60)
    expect(store.allSeen(failed())).toBe(true)

    imports(feed('a', 7), feed('b', 1))
    await wait(60)
    expect(store.allSeen(failed())).toBe(false)

    // Recovered and failed again is new
    imports(feed('a', 0), feed('b', 0))
    await wait(60)
    imports(feed('a', 1), feed('b', 0))
    await wait(60)
    expect(store.allSeen(failed())).toBe(false)
  })

  test('remembers seen failures in the browser', async () => {
    imports(feed('a', 1))
    const store = useImportExportStatusStore()
    store.subscribe(['import'], 60_000)
    await settle()
    store.markSeen(store.failedKeys(['import']))
    await nextTick()

    setActivePinia(createPinia())
    const next = useImportExportStatusStore()
    next.subscribe(['import'], 60_000)
    await settle()
    expect(next.allSeen(next.failedKeys(['import']))).toBe(true)
  })
})

describe('polling failed tasks', () => {
  const ids = (store: ReturnType<typeof useFailedTasksStore>) =>
    store.failedRuns.map((failed) => failed.taskRunId)
  const run = (id: string, workflowId = 'forecast') => ({
    id,
    workflowId,
    status: 'failed',
    time0: '2026-03-01T00:00:00Z',
    dispatchTime: '2026-03-01T11:00:00Z',
  })

  test('requests the failed runs of the last day of known workflows', async () => {
    provider.getTaskRuns.mockResolvedValue({
      taskRuns: [run('1'), run('2', 'hidden')],
    })
    const store = useFailedTasksStore()
    store.subscribe(60_000)
    await settle()

    expect(provider.getTaskRuns).toHaveBeenCalledWith(
      expect.objectContaining({
        taskRunStatusIds: ['F', 'I', 'T'],
        startDispatchTime: '2026-02-28T12:00:00Z',
      }),
    )
    expect(ids(store)).toEqual(['1'])
  })

  test('takes the runs of the panel instead of requesting them too', async () => {
    const store = useFailedTasksStore()
    store.subscribe(60_000)
    await settle()

    const panelRun = (
      taskRunId: string,
      status: TaskStatus,
      dispatch: string,
    ) =>
      ({
        taskRunId,
        status,
        workflowId: 'forecast',
        dispatchTimestamp: Date.parse(dispatch),
      }) as TaskRun
    for (let i = 0; i < 4; i++) {
      await wait(45)
      store.report([
        panelRun('new', TaskStatus.Terminated, '2026-03-01T12:00:00Z'),
        panelRun('old', TaskStatus.Failed, '2026-02-01T12:00:00Z'),
        panelRun('ok', TaskStatus.Approved, '2026-03-01T12:00:00Z'),
      ])
    }
    expect(provider.getTaskRuns).toHaveBeenCalledTimes(1)
    expect(ids(store)).toEqual(['new'])
  })

  test('keeps the last list when a request fails', async () => {
    provider.getTaskRuns.mockResolvedValueOnce({ taskRuns: [run('1')] })
    provider.getTaskRuns.mockRejectedValue(new Error('offline'))
    const store = useFailedTasksStore()
    store.subscribe(60_000)
    await settle()
    await wait(60)

    expect(ids(store)).toEqual(['1'])
    expect(store.failure?.since).toBe(Date.now())
  })

  test.each([403, 404])('asks much less often after a %i', async (status) => {
    provider.getTaskRuns.mockRejectedValue(httpError(status))
    const store = useFailedTasksStore()
    store.subscribe(60_000)
    await wait(29 * 60)
    expect(provider.getTaskRuns).toHaveBeenCalledTimes(1)
    expect(store.failure?.refused).toBe(true)
  })

  test('a 404 after a success is a passing failure', async () => {
    const store = useFailedTasksStore()
    store.subscribe(60_000)
    await settle()
    provider.getTaskRuns.mockRejectedValue(httpError(404))
    await wait(60)
    expect(store.failure?.refused).toBe(false)
    await wait(60)
    expect(provider.getTaskRuns).toHaveBeenCalledTimes(3)
  })

  test('forgets a seen run only when it is older than the period', async () => {
    const taskRuns = [run('1')]
    provider.getTaskRuns.mockResolvedValue({ taskRuns })
    const store = useFailedTasksStore()
    store.subscribe(60_000)
    await settle()
    store.markSeen(store.failedRuns)

    provider.getTaskRuns.mockResolvedValue({ taskRuns: [] })
    await wait(60)
    provider.getTaskRuns.mockResolvedValue({ taskRuns })
    await wait(60)
    expect(store.allSeen()).toBe(true)

    provider.getTaskRuns.mockResolvedValue({ taskRuns: [] })
    await wait(24 * 60 * 60)
    await nextTick()
    const stored = localStorage.getItem(
      'weboc-seen-failures-tasks-v1:https://example.com/a',
    )
    expect(JSON.parse(stored!)).toEqual([])
  })

  test('loads the workflows again when they failed', async () => {
    workflows.failure = { since: 0, refused: false, pending: false }
    useFailedTasksStore().subscribe(60_000)
    await wait(60)
    expect(workflows.fetch).toHaveBeenCalledTimes(2)
  })
})
