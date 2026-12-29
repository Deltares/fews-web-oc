import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { findPreviousTaskRun } from './findPreviousTaskRun'

const mocks = vi.hoisted(() => ({ getTaskRuns: vi.fn(), scenario: vi.fn() }))
vi.mock('@deltares/fews-pi-requests', async (original) => ({
  ...(await original()),
  PiWebserviceProvider: class {
    getTaskRuns = mocks.getTaskRuns
  },
}))
vi.mock('@/services/useTasksRuns', () => ({
  fetchWhatIfScenarioForTaskRun: mocks.scenario,
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => undefined,
}))

const run = (id: string, time0: string) => ({
  id,
  time0,
  dispatchTime: time0,
  status: 'approved',
  workflowId: 'coastal',
})
const current = run('current', '2026-12-26T08:00:00Z')
const previous = run('previous', '2026-12-25T08:00:00Z')
const find = () => findPreviousTaskRun('fews', 'current', new AbortController())

describe('findPreviousTaskRun', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.getTaskRuns.mockImplementation(({ taskRunIds }) => ({
      taskRuns: taskRunIds ? [current] : [current, previous],
    }))
    mocks.scenario.mockResolvedValue(null)
  })

  it('gives the run before, as a pick', async () => {
    expect(await find()).toMatchObject({
      taskRunId: 'previous',
      workflowId: 'coastal',
      timeZeroTimestamp: Date.parse(previous.time0),
    })
    expect(mocks.getTaskRuns).toHaveBeenCalledTimes(2)
  })

  it('looks further back when there is none yet', async () => {
    mocks.getTaskRuns.mockImplementation(({ taskRunIds }) => ({
      taskRuns: taskRunIds ? [current] : [],
    }))
    expect(await find()).toBe('none')
    expect(
      mocks.getTaskRuns.mock.calls.slice(1).map(([f]) => f.startForecastTime),
    ).toEqual([
      '2026-12-19T08:00:00Z',
      '2026-09-27T08:00:00Z',
      '1900-01-01T00:00:00Z',
    ])
  })

  it('says that FEWS does not know the run any more', async () => {
    mocks.getTaskRuns.mockResolvedValue({})
    expect(await find()).toBe('unknownRun')
  })
})
