import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getSeriesIdentity } from '@/lib/timeseries/seriesIdentity'
import { createPreviousRunFinder } from './findSeriesOfPreviousRun'

const mocks = vi.hoisted(() => ({
  getTaskRuns: vi.fn(),
  getTimeSeriesWithRelativeUrl: vi.fn(),
  fetchDisplaysOfRun: vi.fn(),
}))
vi.mock('@deltares/fews-pi-requests', () => ({
  DocumentFormat: { PI_JSON: 'PI_JSON' },
  PiWebserviceProvider: class {
    getTaskRuns = mocks.getTaskRuns
    getTimeSeriesWithRelativeUrl = mocks.getTimeSeriesWithRelativeUrl
  },
}))
vi.mock('@/services/useDisplayConfig', () => ({
  fetchDisplaysOfRun: mocks.fetchDisplaysOfRun,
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

const header = (qualifierId: string) =>
  ({
    moduleInstanceId: 'model',
    qualifierId: [qualifierId],
  }) as unknown as Parameters<typeof getSeriesIdentity>[0]

const series = (key: string, name: string) =>
  ({
    name,
    dataResources: [key],
    locationId: 'north',
    taskRunId: 'previous',
  }) as ChartSeries

const display = {
  plotId: 'plot',
  filter: { filterId: 'forecasts' },
  requests: ['raw', 'main'].map((key) => ({
    key,
    request: `timeseries?timeSeriesIds=${key}`,
  })),
  subplots: [{ series: [series('raw', 'Flow [1]'), series('main', 'Other')] }],
} as unknown as DisplayConfig

const query = {
  display,
  item: series('x', 'Flow [2]'),
  taskRunId: 'current',
  identity: getSeriesIdentity(header('main')),
}

describe('createPreviousRunFinder', () => {
  const find = (finder = createPreviousRunFinder('https://fews.test')) =>
    finder.find(query, new AbortController())

  beforeEach(() => {
    mocks.getTaskRuns.mockImplementation(
      async ({ taskRunIds }: { taskRunIds?: string }) => ({
        taskRuns: taskRunIds ? [current] : [current, previous],
      }),
    )
    mocks.fetchDisplaysOfRun.mockResolvedValue([display])
    mocks.getTimeSeriesWithRelativeUrl.mockImplementation(
      async (url: string) => ({
        timeSeries: [
          { header: header(url.includes('=main') ? 'main' : 'raw') },
        ],
      }),
    )
  })
  afterEach(() => vi.clearAllMocks())

  it('finds the series by its header, also with another name', async () => {
    expect(await find()).toEqual({
      type: 'found',
      t0: new Date(previous.time0),
      taskRunId: 'previous',
      request: 'timeseries?timeSeriesIds=main',
    })
    expect(mocks.getTimeSeriesWithRelativeUrl.mock.calls).toEqual([
      ['timeseries?timeSeriesIds=raw&onlyHeaders=true'],
      ['timeseries?timeSeriesIds=main&onlyHeaders=true'],
    ])
  })

  it('asks the run and its display once for all series', async () => {
    const finder = createPreviousRunFinder('https://fews.test')
    await find(finder)
    await find(finder)
    expect(mocks.getTaskRuns).toHaveBeenCalledTimes(2)
    expect(mocks.fetchDisplaysOfRun).toHaveBeenCalledTimes(1)
    finder.forget()
    await find(finder)
    expect(mocks.fetchDisplaysOfRun).toHaveBeenCalledTimes(2)
  })

  it('looks further back until there is a run', async () => {
    mocks.getTaskRuns.mockResolvedValue({ taskRuns: [current] })
    expect(await find()).toEqual({ type: 'none' })
    expect(
      mocks.getTaskRuns.mock.calls
        .slice(1)
        .map(([{ startForecastTime }]) => startForecastTime),
    ).toEqual([
      '2026-12-19T08:00:00Z',
      '2026-09-27T08:00:00Z',
      '1900-01-01T00:00:00Z',
    ])
  })

  it('says when the run or the series is not known', async () => {
    mocks.getTimeSeriesWithRelativeUrl.mockResolvedValue({ timeSeries: [] })
    expect(await find()).toMatchObject({ type: 'notInRun' })
    mocks.getTaskRuns.mockResolvedValue({})
    expect(await find()).toEqual({ type: 'unknownRun' })
  })
})
