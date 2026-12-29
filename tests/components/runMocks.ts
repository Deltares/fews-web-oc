import type { Page, Route } from '@playwright/test'

const HOUR = 3_600_000

/** T0 of the runs of the model, by the end of their id */
export const T0: Record<string, number> = {
  new: Date.parse('2026-12-26T20:00:00Z'),
  now: Date.parse('2026-12-26T08:00:00Z'),
  before: Date.parse('2026-12-25T20:00:00Z'),
  first: Date.parse('2026-12-25T08:00:00Z'),
}
const START = Date.parse('2026-12-24T08:00:00Z')
const END = Date.parse('2027-01-04T08:00:00Z')

function piDate(time: number) {
  const iso = new Date(time).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

/** Rises to a peak at a time, and falls after it */
export const peak = (max: number, time: string) => (now: number) =>
  Math.max(100, max - (2 * Math.abs(now - Date.parse(time))) / HOUR)

interface RunMock {
  values: (time: number) => number
  /** The first value; a day before T0 without */
  start?: string
  /** The last value; the end of the period without */
  end?: string
  unit?: string
  qualifiers?: string[]
  /** What is not as in other task runs */
  taskRun?: object
}

export interface MockOptions {
  /** The T0 in the headers of the current run, when that is another one */
  forecastT0?: (parameter: string) => number
  /** The current run of the display */
  current?: () => string
  /** The runs that the display has, e.g. as the user picked them */
  shown?: string[]
  runs?: Record<string, RunMock>
  taskRuns?: object[]
  ensemble?: boolean
  /** The second series is drawn as bars */
  bars?: boolean
  /** Without the second series */
  oneSeries?: boolean
  /** Runs that the display does not give, also when they are picked */
  withheld?: string[]
  /** Called for each request before it is answered, to wait or to fail */
  onRequest?: (name: string, url: URL) => Promise<'fail' | void>
}

export const defaultRuns: Record<string, RunMock> = {
  now: { values: peak(500, '2026-12-31T12:00:00Z') },
  before: { values: peak(420, '2027-01-02T12:00:00Z') },
  new: { values: peak(480, '2026-12-31T12:00:00Z') },
  first: { values: peak(460, '2026-12-31T00:00:00Z') },
}

export const taskRun = (id: string, options: object = {}) => ({
  id: `run-${id}`,
  forecast: true,
  current: id === 'now',
  status: 'approved',
  workflowId: 'coastal',
  time0: new Date(T0[id]).toISOString(),
  dispatchTime: new Date(T0[id] + HOUR).toISOString(),
  topologyAssociations: { layerIds: [] },
  ...options,
})

/** The display of a location, with the series of its runs */
function actions(
  location: string,
  runs: string[],
  { bars, oneSeries }: MockOptions,
) {
  const parameters = [
    ['flow', 'Flow', '#0000ff'],
    ...(oneSeries ? [] : [['level', 'Level', '#009900']]),
  ]
  const series = runs.flatMap((run, index) =>
    parameters.map((parameter) => [run, `[${index + 1}]`, ...parameter]),
  )
  const items = series.map(([run, number, parameter, name, color]) => ({
    request: `${location}.${parameter}.${run}`,
    legend: `${name} ${location} ${number}`,
    color,
    type: 'line',
    lineStyle: bars && parameter === 'level' ? 'bar' : 'solid;thick',
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    locationId: location,
    parameterId: parameter,
    taskRunId: `run-${run}`,
    yAxis: { axisPosition: 'left', axisLabel: 'Flow (m3/s)' },
    thresholds:
      parameter === 'flow'
        ? [
            { value: 390, label: 'High', color: '#cc0000' },
            { value: 900, label: 'Extreme', color: '#880000' },
          ]
        : [],
  }))
  return {
    results: [
      {
        type: 'PI',
        requests: items.map(({ request }) => ({
          key: request,
          request: `rest/fewspiservice/v1/timeseries?timeSeriesIds=${request}&documentFormat=PI_JSON`,
        })),
        config: {
          timeSeriesDisplay: {
            plotId: 'station',
            title: `Station ${location}`,
            index: 0,
            forecastLegend: runs
              .map((_, index) => `Coastal: [${index + 1}] 2000-01-01 12:00 GMT`)
              .join('\n'),
            period: { startDate: piDate(START), endDate: piDate(END) },
            subplots: [{ items }],
          },
        },
      },
    ],
    taskRunIds: runs.map((run) => `run-${run}`),
  }
}

function timeSeries(url: URL, options: MockOptions) {
  const [location, parameter, run] = url.searchParams
    .get('timeSeriesIds')!
    .split('.')
  const mock = { ...defaultRuns, ...options.runs }[run]
  const toTime = (name: string, otherwise: number) =>
    Date.parse(url.searchParams.get(name) ?? '') || otherwise
  const start = Math.max(
    toTime('startTime', START),
    mock.start ? Date.parse(mock.start) : T0[run] - 24 * HOUR,
  )
  const end = Math.min(
    toTime('endTime', END),
    mock.end ? Date.parse(mock.end) : END,
  )
  const events = []
  for (let time = Math.ceil(start / HOUR) * HOUR; time <= end; time += HOUR) {
    const value = parameter === 'flow' ? mock.values(time) : 200
    events.push({ ...piDate(time), value: value.toFixed(2), flag: '0' })
  }
  const header = {
    type: 'instantaneous',
    moduleInstanceId: 'Coastal_forecast',
    locationId: location,
    parameterId: parameter,
    qualifierId: mock.qualifiers ?? ['main'],
    timeStep: { unit: 'hour', multiplier: '1' },
    startDate: piDate(start),
    endDate: piDate(end),
    forecastDate: piDate(
      (run === 'now' ? options.forecastT0?.(parameter) : undefined) ?? T0[run],
    ),
    missVal: '-999.0',
    stationName: location,
    units: mock.unit ?? 'm3/s',
  }
  const onlyHeaders = url.searchParams.get('onlyHeaders') === 'true'
  const members = options.ensemble ? ['1', '2'] : [undefined]
  return {
    version: '1.34',
    timeZone: '0.0',
    timeSeries: members.map((member) => ({
      header: member
        ? { ...header, ensembleId: 'E', ensembleMemberId: member }
        : header,
      events: onlyHeaders ? undefined : events,
    })),
  }
}

export async function mockWebService(page: Page, options: MockOptions = {}) {
  /** The requests that finding and picking the run before cause */
  const requests: string[] = []
  await page.route('**/test-fews/**', async (route: Route) => {
    const url = new URL(route.request().url())
    const name = url.pathname.split('/').at(-1)!
    const ids = url.searchParams.getAll('taskRunIds').join(',')
    const series = url.searchParams.get('timeSeriesIds') ?? ''
    const isForPrevious =
      url.searchParams.has('workflowId') ||
      (name === 'actions' && ids !== '') ||
      series.endsWith('.before')
    if (isForPrevious) requests.push(name + url.search)
    if ((await options.onRequest?.(name, url)) === 'fail')
      return route.fulfill({ status: 500, body: 'Internal Server Error' })
    // As FEWS does without a format
    if (name === 'taskruns' && !url.searchParams.has('documentFormat'))
      return route.fulfill({ body: '<TaskRuns/>', contentType: 'text/xml' })
    const json = () => {
      if (name === 'timeseries') return timeSeries(url, options)
      if (name === 'actions') {
        const shown = options.shown ?? [options.current?.() ?? 'now']
        // The current runs stay beside the picked ones
        const picked = ids.split(',').flatMap((id) => id.slice(4) || [])
        const runs = [...new Set([...shown, ...picked])].filter(
          (run) => !options.withheld?.includes(run),
        )
        const location = url.searchParams.get('locationIds') ?? 'north'
        return actions(location, runs, options)
      }
      if (name === 'taskruns') {
        const taskRuns = options.taskRuns ?? [taskRun('now'), taskRun('before')]
        return {
          taskRuns: ids
            ? Object.keys(T0)
                .map((id) => taskRun(id, options.runs?.[id]?.taskRun))
                .filter(({ id }) => ids.split(',').includes(id))
            : taskRuns,
        }
      }
      if (name === 'workflows')
        return { workflows: [{ id: 'coastal', name: 'Coastal model' }] }
      // Asked by the panel with the runs
      return { moduleRunTimes: [], whatIfTemplates: [] }
    }
    // The page can be gone, or the request stopped
    await route.fulfill({ json: json() }).catch(() => undefined)
  })
  return requests
}
