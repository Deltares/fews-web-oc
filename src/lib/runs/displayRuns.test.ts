import { describe, expect, it } from 'vite-plus/test'
import {
  convertFewsPiTaskRunToTaskRun,
  TaskStatus,
  type TaskRun,
} from '@/lib/taskruns'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import {
  countRunIndexes,
  expectsDisplayRuns,
  findNewerRun,
  getDisplayRuns,
  getDisplayTaskRunIds,
  getRunAge,
  getRunKeys,
  getStyledRunKeys,
  getLegendRunIndexes,
  getReplacedRunIds,
  getRunIndex,
  selectShownRuns,
  type DisplayRun,
} from './displayRuns'

const T0 = new Date('2026-12-24T00:00:00Z')
const EARLIER = new Date('2026-12-23T12:00:00Z')

function resource(
  header: Partial<Series['header']> = {},
  ensemble?: Series['ensemble'],
): Series {
  const series = new Series(new SeriesUrlRequest('test', '/series'))
  series.header = { ...header }
  series.ensemble = ensemble
  return series
}

// What the backend writes in the tooltip of the legend: one line per run
const LEGEND = 'Model: [1] 24-12-2026 00:00\nModel: [2] 23-12-2026 12:00'

function item(name: string, key: string, taskRunId?: string) {
  return { name, taskRunId, dataResources: [key] }
}

function taskRun(overrides: Partial<TaskRun> = {}): TaskRun {
  return {
    taskRunId: 'run-a',
    workflowId: 'coastal',
    fssId: null,
    status: TaskStatus.Approved,
    description: null,
    timeZeroTimestamp: T0.getTime(),
    dispatchTimestamp: null,
    completionTimestamp: null,
    userId: null,
    isCurrent: true,
    outputStartTimestamp: null,
    outputEndTimestamp: null,
    whatIfScenario: null,
    ...overrides,
  }
}

function run(overrides: Partial<DisplayRun> = {}): DisplayRun {
  return { key: 'a', name: 'Coastal model', t0: T0, ...overrides }
}

describe('getRunIndex', () => {
  const legend = getLegendRunIndexes(LEGEND)

  it('reads the number in brackets that the legend has a line for', () => {
    expect(getRunIndex({ name: 'Water level [2] Forecast' }, legend)).toBe(2)
    expect(getRunIndex({ name: 'Water level observed' }, legend)).toBe(
      undefined,
    )
  })

  it('does not take a number in the name of a location for a run', () => {
    const none = getLegendRunIndexes(undefined)
    expect(getRunIndex({ name: 'Gauge [2] observed' }, none)).toBeUndefined()
    expect(getRunIndex({ name: 'Gauge [7] observed' }, legend)).toBeUndefined()
    expect(getRunIndex({ name: 'Gauge [7] level [1] Forecast' }, legend)).toBe(
      1,
    )
    // Both are in the legend: the index is written after the name
    expect(getRunIndex({ name: 'Gauge [2] level [1] Forecast' }, legend)).toBe(
      1,
    )
  })

  it('takes the last number of a series with a task run and no legend', () => {
    const none = getLegendRunIndexes(undefined)
    expect(
      getRunIndex({ name: 'Gauge [7] level [1]', taskRunId: 'run-a' }, none),
    ).toBe(1)
    expect(getRunIndex({ name: 'Level', taskRunId: 'run-a' }, none)).toBe(
      undefined,
    )
  })
})

describe('expectsDisplayRuns', () => {
  it('is true for a series with a run index or a task run', () => {
    expect(expectsDisplayRuns([{ name: 'Level [1]' }], LEGEND)).toBe(true)
    expect(expectsDisplayRuns([{ name: 'Level', taskRunId: 'run-a' }])).toBe(
      true,
    )
    expect(expectsDisplayRuns([{ name: 'Level' }], LEGEND)).toBe(false)
    expect(expectsDisplayRuns([{ name: 'Gauge [2] observed' }])).toBe(false)
    expect(expectsDisplayRuns([])).toBe(false)
  })
})

describe('getDisplayRuns', () => {
  it('has no runs for a display without series or without data', () => {
    expect(getDisplayRuns({ series: [], resources: {} })).toEqual([])
    expect(
      getDisplayRuns({
        series: [item('Level [1]', 'a')],
        resources: {},
        forecastLegend: LEGEND,
      }),
    ).toEqual([])
  })

  it('does not take a forecast date alone for a run', () => {
    const runs = getDisplayRuns({
      series: [item('Level observed', 'a')],
      resources: { a: resource({ forecastDate: T0, source: 'Import' }) },
      forecastLegend: LEGEND,
    })
    expect(runs).toEqual([])
  })

  it('uses the forecast date and module of an indexed series', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1] Forecast', 'a')],
      resources: { a: resource({ forecastDate: T0, source: 'CoastalFc' }) },
      forecastLegend: LEGEND,
    })
    expect(runs).toEqual([
      {
        key: `1:${T0.getTime()}`,
        index: 1,
        taskRunId: undefined,
        workflowId: undefined,
        name: 'CoastalFc',
        t0: T0,
        isCurrent: undefined,
      },
    ])
  })

  it('says that a run is a what-if', () => {
    const [run] = getDisplayRuns({
      series: [item('Level [1]', 'a', 'run-a')],
      resources: { a: resource({ forecastDate: T0 }) },
      forecastLegend: LEGEND,
      taskRuns: [taskRun({ isWhatIf: true })],
    })
    expect(run.isWhatIf).toBe(true)
  })

  it('leaves out an indexed series without forecast date or task run', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a')],
      resources: { a: resource({ source: 'CoastalFc' }) },
      forecastLegend: LEGEND,
    })
    expect(runs).toEqual([])
  })

  it('makes one run of the forecast and hindcast series of an index', () => {
    const runs = getDisplayRuns({
      series: [
        item('Level [1] Forecast', 'a'),
        item('Level [1] Hindcast', 'b'),
        item('Level observed', 'c'),
      ],
      resources: {
        a: resource({ forecastDate: T0, source: 'CoastalFc' }),
        b: resource({ forecastDate: T0, source: 'CoastalHc' }),
        c: resource({ source: 'Import' }),
      },
      forecastLegend: LEGEND,
    })
    expect(runs).toHaveLength(1)
    expect(runs[0].name).toBe('CoastalFc, CoastalHc')
  })

  it('takes name, T0 and status from the task run of the series', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a', 'run-a')],
      // The forecast date of the series differs: the task run decides
      resources: { a: resource({ forecastDate: EARLIER }) },
      taskRuns: [taskRun({ isCurrent: false })],
      workflowName: (id) => (id === 'coastal' ? 'Coastal model' : undefined),
    })
    expect(runs).toEqual([
      {
        key: 'run-a',
        index: 1,
        taskRunId: 'run-a',
        workflowId: 'coastal',
        name: 'Coastal model',
        t0: T0,
        isCurrent: false,
      },
    ])
  })

  it('falls back to the workflow id without a workflow name', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a', 'run-a')],
      resources: { a: resource({ forecastDate: T0 }) },
      taskRuns: [taskRun()],
    })
    expect(runs[0].name).toBe('coastal')
  })

  it('shows a run before its series only when its request names it', () => {
    const input = {
      series: [item('Level [1]', 'a', 'run-a')],
      resources: {},
      taskRuns: [taskRun()],
    }
    const request = '/timeseries?locationIds=x'
    expect(getDisplayRuns(input)).toEqual([])
    expect(
      getDisplayRuns({ ...input, requests: [{ key: 'a', request }] }),
    ).toEqual([])
    const runs = getDisplayRuns({
      ...input,
      requests: [{ key: 'a', request: `${request}&taskRunIds=run-a` }],
    })
    expect(runs.map((r) => r.taskRunId)).toEqual(['run-a'])
  })

  it('finds the task run of the display by T0 when only one fits', () => {
    const input = {
      series: [item('Level [1]', 'a'), item('Level [2]', 'b')],
      resources: {
        a: resource({ forecastDate: T0 }),
        b: resource({ forecastDate: EARLIER }),
      },
      taskRunIds: ['run-a', 'run-b', 'run-c'],
      forecastLegend: LEGEND,
    }
    const runs = getDisplayRuns({
      ...input,
      taskRuns: [
        taskRun(),
        taskRun({ taskRunId: 'run-b', timeZeroTimestamp: EARLIER.getTime() }),
        // Two task runs with the same T0: no way to tell which one it is
        taskRun({ taskRunId: 'run-c', timeZeroTimestamp: EARLIER.getTime() }),
        // Not of this display
        taskRun({ taskRunId: 'other' }),
      ],
    })
    expect(runs.map((r) => [r.index, r.taskRunId])).toEqual([
      [1, 'run-a'],
      [2, undefined],
    ])
  })

  it('does not match by T0 while a task run of the display is not known', () => {
    // run-b can be another workflow with the same T0 as run-a
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a')],
      resources: { a: resource({ forecastDate: T0, source: 'CoastalFc' }) },
      taskRunIds: ['run-a', 'run-b'],
      taskRuns: [taskRun()],
      forecastLegend: LEGEND,
    })
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({
      taskRunId: undefined,
      name: 'CoastalFc',
      isCurrent: undefined,
    })
  })

  it('gives no task run to two indexes with the same T0', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a'), item('Flow [2]', 'b')],
      resources: {
        a: resource({ forecastDate: T0, source: 'CoastalFc' }),
        b: resource({ forecastDate: T0, source: 'RiverFc' }),
      },
      taskRunIds: ['run-a'],
      taskRuns: [taskRun({ isCurrent: false })],
      forecastLegend: LEGEND,
    })
    expect(runs.map((r) => [r.index, r.taskRunId, r.isCurrent])).toEqual([
      [1, undefined, undefined],
      [2, undefined, undefined],
    ])
    expect(new Set(runs.map((r) => r.key)).size).toBe(2)
  })

  it('does not match two workflows with the same T0', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a'), item('Flow [2]', 'b')],
      resources: {
        a: resource({ forecastDate: T0, source: 'CoastalFc' }),
        b: resource({ forecastDate: T0, source: 'RiverFc' }),
      },
      taskRunIds: ['run-a', 'run-b'],
      taskRuns: [
        taskRun(),
        taskRun({ taskRunId: 'run-b', workflowId: 'river', isCurrent: false }),
      ],
      forecastLegend: LEGEND,
    })
    expect(runs.map((r) => [r.name, r.isCurrent])).toEqual([
      ['CoastalFc', undefined],
      ['RiverFc', undefined],
    ])
  })

  it('does not give a task run of a series to another index', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a', 'run-a'), item('Flow [2]', 'b')],
      resources: {
        a: resource({ forecastDate: T0 }),
        b: resource({ forecastDate: T0, source: 'RiverFc' }),
      },
      taskRuns: [taskRun()],
      forecastLegend: LEGEND,
    })
    expect(runs.map((r) => [r.index, r.taskRunId])).toEqual([
      [1, 'run-a'],
      [2, undefined],
    ])
  })

  it('has no run for a number in the name of a location', () => {
    const resources = {
      a: resource({ forecastDate: T0, source: 'Import' }),
      b: resource({ forecastDate: T0, source: 'CoastalFc' }),
    }
    expect(
      getDisplayRuns({
        series: [item('Gauge [2] observed', 'a')],
        resources,
      }),
    ).toEqual([])
    const runs = getDisplayRuns({
      series: [
        item('Gauge [7] observed', 'a'),
        item('Gauge [7] level [1] Forecast', 'b'),
      ],
      resources,
      forecastLegend: LEGEND,
    })
    expect(runs.map((r) => [r.index, r.name])).toEqual([[1, 'CoastalFc']])
  })

  it('leaves out an index that two runs would have', () => {
    const runs = getDisplayRuns({
      series: [
        item('Level [1] Forecast', 'a'),
        item('Level [1] Hindcast', 'b'),
        item('Level [2] Forecast', 'c'),
      ],
      resources: {
        a: resource({ forecastDate: T0, source: 'CoastalFc' }),
        b: resource({ forecastDate: EARLIER, source: 'CoastalHc' }),
        c: resource({ forecastDate: EARLIER, source: 'RiverFc' }),
      },
      forecastLegend: LEGEND,
    })
    expect(runs.map((r) => [r.index, r.name])).toEqual([
      [undefined, 'CoastalFc'],
      [2, 'RiverFc'],
      [undefined, 'CoastalHc'],
    ])
    expect(new Set(runs.map((r) => r.key)).size).toBe(3)
  })

  it('keeps one run for series of a task run with other forecast dates', () => {
    const runs = getDisplayRuns({
      series: [
        item('Level [1] Forecast', 'a', 'run-a'),
        item('Level [1] Hindcast', 'b', 'run-a'),
      ],
      resources: {
        a: resource({ forecastDate: T0 }),
        b: resource({ forecastDate: EARLIER }),
      },
      taskRuns: [taskRun()],
      forecastLegend: LEGEND,
    })
    expect(runs.map((r) => [r.index, r.taskRunId, r.t0])).toEqual([
      [1, 'run-a', T0],
    ])
  })

  it('reads many ensemble members once', () => {
    const resources: Record<string, Series> = {}
    const series = []
    for (let request = 0; request < 100; request++) {
      series.push(item(`Level ${request} [1]`, `r${request}`, 'run-a'))
      for (let member = 0; member < 50; member++) {
        resources[`r${request}[ens:${member}]`] = resource(
          { forecastDate: T0 },
          { requestKey: `r${request}`, memberId: `${member}` },
        )
      }
    }
    const runs = getDisplayRuns({ series, resources, taskRuns: [taskRun()] })
    expect(runs).toHaveLength(1)
  })

  it('gives no status when the task runs do not say it', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a', 'run-a')],
      resources: { a: resource({ forecastDate: T0 }) },
      taskRuns: [taskRun()],
      hasStatus: false,
      workflowName: () => 'Coastal model',
    })
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({
      taskRunId: 'run-a',
      name: 'Coastal model',
      t0: T0,
      isCurrent: undefined,
    })
  })

  describe('a run that is no longer current', () => {
    const superseded = taskRun({ isCurrent: false })
    const twin = taskRun({ taskRunId: 'run-b', isCurrent: true })
    const input = (request: string) => ({
      series: [item('Level [1]', 'a', 'run-a')],
      resources: { a: resource({ forecastDate: T0 }) },
      taskRuns: [superseded],
      requests: [{ key: 'a', request }],
    })
    const status = (runs: DisplayRun[]) => runs.map((r) => r.isCurrent)

    it('is non-current when no other run can have made the series', () => {
      expect(status(getDisplayRuns(input('/timeseries?x=1')))).toEqual([false])
      // Other runs the client knows: another workflow, another T0, and one
      // with the same T0 that is not current either
      const knownTaskRuns = [
        taskRun({ taskRunId: 'run-c', workflowId: 'river' }),
        taskRun({ taskRunId: 'run-d', timeZeroTimestamp: EARLIER.getTime() }),
        taskRun({ taskRunId: 'run-e', isCurrent: false }),
      ]
      expect(
        status(getDisplayRuns({ ...input('/timeseries?x=1'), knownTaskRuns })),
      ).toEqual([false])
    })

    it('has no status when a current run of the workflow has the same T0', () => {
      const runs = getDisplayRuns({
        ...input('/timeseries?x=1'),
        knownTaskRuns: [twin],
      })
      // Still the name and T0, which both runs share
      expect(runs.map((r) => [r.workflowId, r.t0, r.isCurrent])).toEqual([
        ['coastal', T0, undefined],
      ])
    })

    it('is non-current when the request names its task run', () => {
      const runs = getDisplayRuns({
        ...input('/timeseries?taskRunIds=run-a'),
        knownTaskRuns: [twin],
      })
      expect(status(runs)).toEqual([false])
    })
  })

  describe('series that were loaded after the display was configured', () => {
    const LATER = new Date('2026-12-24T12:00:00Z')
    const input = (request: string) => ({
      series: [item('Level [1]', 'a', 'run-a')],
      resources: { a: resource({ forecastDate: LATER, source: 'CoastalFc' }) },
      taskRuns: [taskRun()],
      requests: [{ key: 'a', request }],
      forecastLegend: LEGEND,
    })

    // What is drawn: module and forecast date of the series, nothing else
    const newer = {
      key: `1:${LATER.getTime()}`,
      index: 1,
      name: 'CoastalFc',
      t0: LATER,
      taskRunId: undefined,
      workflowId: undefined,
      isCurrent: undefined,
    }

    it('names a newer run only by what its series say', () => {
      // The request follows the current run, and the data has a later T0
      for (const request of [
        '/timeseries?locationIds=x',
        // Another task run than the one of the series
        '/timeseries?taskRunIds=run-b',
      ]) {
        expect(getDisplayRuns(input(request))).toStrictEqual([newer])
      }
      // No requests known: nothing says the series stay of this run
      expect(
        getDisplayRuns({ ...input(''), requests: undefined }),
      ).toStrictEqual([newer])
    })

    it('names a newer run once for several replaced runs', () => {
      const runs = getDisplayRuns({
        ...input('/timeseries?locationIds=x'),
        series: [
          item('Level Forecast', 'a', 'run-a'),
          item('Level Hindcast', 'b', 'run-b'),
        ],
        resources: {
          a: resource({ forecastDate: LATER, source: 'CoastalFc' }),
          b: resource({ forecastDate: LATER, source: 'CoastalHind' }),
        },
        taskRuns: [taskRun(), taskRun({ taskRunId: 'run-b' })],
        requests: [],
        forecastLegend: undefined,
      })
      expect(runs.map((r) => [r.name, r.t0, r.taskRunId])).toEqual([
        ['CoastalFc, CoastalHind', LATER, undefined],
      ])
    })

    it('names the runs that it leaves out', () => {
      const getIds = (request: string) => getReplacedRunIds(input(request))
      expect(getIds('/timeseries?locationIds=x')).toEqual(['run-a'])
      expect(getIds('/timeseries?taskRunIds=run-a')).toEqual([])
    })

    it('keeps a run whose request names its task run', () => {
      for (const request of [
        '/timeseries?locationIds=x&taskRunIds=run-a',
        '/timeseries?taskRunIds=run-b%2Crun-a&locationIds=x',
      ]) {
        const runs = getDisplayRuns(input(request))
        expect(runs.map((r) => [r.taskRunId, r.t0, r.isCurrent])).toEqual([
          ['run-a', T0, true],
        ])
      }
    })

    it('finds the request of a series of a grid request', () => {
      const runs = getDisplayRuns({
        ...input('/timeseries/grid?taskRunIds=run-a'),
        series: [item('Level [1]', 'a[3]', 'run-a')],
        resources: { 'a[3]': resource({ forecastDate: LATER }) },
      })
      expect(runs.map((r) => r.taskRunId)).toEqual(['run-a'])
    })

    it('keeps a run whose series have the T0 of the task run or none', () => {
      for (const forecastDate of [T0, EARLIER, undefined]) {
        const runs = getDisplayRuns({
          ...input('/timeseries?locationIds=x'),
          resources: { a: resource({ forecastDate }) },
        })
        expect(runs.map((r) => r.taskRunId)).toEqual(['run-a'])
      }
    })

    it('names both runs when only some series are newer', () => {
      const mixed = (isCurrent: boolean) =>
        getDisplayRuns({
          ...input('/timeseries?locationIds=x'),
          series: [
            item('Level [1] Forecast', 'a', 'run-a'),
            item('Level [1] Hindcast', 'b', 'run-a'),
          ],
          resources: {
            a: resource({ forecastDate: T0, source: 'CoastalHind' }),
            b: resource({ forecastDate: LATER, source: 'CoastalFc' }),
          },
          taskRuns: [taskRun({ isCurrent })],
          requests: [
            { key: 'a', request: '/timeseries?taskRunIds=run-a' },
            { key: 'b', request: '/timeseries?locationIds=x' },
          ],
        })
      // The newer one first; two runs cannot have index 1
      expect(
        mixed(true).map((r) => [r.taskRunId, r.name, r.t0, r.index]),
      ).toEqual([
        [undefined, 'CoastalFc', LATER, undefined],
        ['run-a', 'coastal', T0, undefined],
      ])
      // "Current" was answered before the newer series came
      expect(mixed(true)[1].isCurrent).toBeUndefined()
      expect(mixed(false)[1].isCurrent).toBe(false)
    })
  })

  it('ignores task runs that are not of the display', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a')],
      resources: { a: resource({ forecastDate: T0 }) },
      taskRuns: [taskRun()],
      forecastLegend: LEGEND,
    })
    expect(runs[0].taskRunId).toBeUndefined()
    expect(runs[0].isCurrent).toBeUndefined()
  })

  it('sorts the newest run first and keeps the index', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a'), item('Level [2]', 'b')],
      resources: {
        a: resource({ forecastDate: EARLIER }),
        b: resource({ forecastDate: T0 }),
      },
      forecastLegend: LEGEND,
    })
    expect(runs.map((r) => r.index)).toEqual([2, 1])
  })

  it('finds the series of ensemble members by their request', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a')],
      resources: {
        'a[ens:1]': resource(
          { forecastDate: T0, source: 'Ens' },
          { requestKey: 'a', memberId: '1' },
        ),
        'a[ens:2]': resource(
          { forecastDate: T0, source: 'Ens' },
          { requestKey: 'a', memberId: '2' },
        ),
      },
      forecastLegend: LEGEND,
    })
    expect(runs).toHaveLength(1)
    expect(runs[0].name).toBe('Ens')
  })
})

describe('countRunIndexes', () => {
  it('counts the run indexes of the series of a display', () => {
    const series = [
      { name: 'Level [1] Forecast' },
      { name: 'Level [1] Hindcast' },
      { name: 'Level [2] Forecast' },
      { name: 'Gauge [7] observed' },
    ]
    expect(countRunIndexes(series, LEGEND)).toBe(2)
    expect(countRunIndexes(series.slice(0, 2), LEGEND)).toBe(1)
    expect(countRunIndexes(series)).toBe(0)
  })
})

describe('getDisplayTaskRunIds', () => {
  it('collects the ids of the display and of its series', () => {
    expect(
      getDisplayTaskRunIds({
        series: [item('Level [1]', 'a', 'run-a'), item('Level [2]', 'b')],
        taskRunIds: ['run-c', 'run-a'],
      }),
    ).toEqual(['run-c', 'run-a'])
  })
})

describe('selectShownRuns', () => {
  const runs = [1, 2, 3, 4].map((index) => run({ key: `${index}`, index }))

  it('shows up to two runs', () => {
    expect(selectShownRuns([])).toEqual({ shown: [], hiddenCount: 0 })
    expect(selectShownRuns(runs.slice(0, 2)).hiddenCount).toBe(0)
  })

  it('shows the newest and the oldest of more runs', () => {
    const { shown, hiddenCount } = selectShownRuns(runs)
    expect(shown.map((r) => r.index)).toEqual([1, 4])
    expect(hiddenCount).toBe(2)
  })
})

describe('getRunAge', () => {
  const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000)

  it('counts minutes, then hours, then days', () => {
    expect(getRunAge(T0, at(0))).toEqual({
      value: 0,
      unit: 'minutes',
      ahead: false,
    })
    expect(getRunAge(T0, at(59)).value).toBe(59)
    expect(getRunAge(T0, at(60))).toMatchObject({ value: 1, unit: 'hours' })
    expect(getRunAge(T0, at(18 * 60 + 59))).toMatchObject({
      value: 18,
      unit: 'hours',
    })
    expect(getRunAge(T0, at(47 * 60))).toMatchObject({
      value: 47,
      unit: 'hours',
    })
    expect(getRunAge(T0, at(48 * 60))).toMatchObject({ value: 2, unit: 'days' })
  })

  it('knows a T0 that is still to come', () => {
    expect(getRunAge(T0, at(-120))).toEqual({
      value: 2,
      unit: 'hours',
      ahead: true,
    })
  })
})

describe('findNewerRun', () => {
  const shown = [run({ workflowId: 'coastal' })]
  const later = T0.getTime() + 12 * 3_600_000

  it('finds a later run of a shown workflow', () => {
    const candidates = [
      taskRun({ taskRunId: 'old', timeZeroTimestamp: EARLIER.getTime() }),
      taskRun({ taskRunId: 'same' }),
      taskRun({
        taskRunId: 'other',
        workflowId: 'river',
        timeZeroTimestamp: later,
      }),
      taskRun({ taskRunId: 'new', timeZeroTimestamp: later }),
    ]
    expect(findNewerRun(shown, candidates)?.taskRunId).toBe('new')
  })

  it('compares with the newest shown run of the workflow', () => {
    const runs = [
      run({ workflowId: 'coastal', t0: EARLIER }),
      run({ workflowId: 'coastal' }),
    ]
    expect(findNewerRun(runs, [taskRun()])).toBeUndefined()
  })

  it('does not offer a what-if run as a newer forecast', () => {
    const whatIf = taskRun({
      taskRunId: 'what-if',
      timeZeroTimestamp: later + 3_600_000,
      isWhatIf: true,
    })
    expect(findNewerRun(shown, [whatIf])).toBeUndefined()
    const forecast = taskRun({ taskRunId: 'new', timeZeroTimestamp: later })
    expect(findNewerRun(shown, [whatIf, forecast])?.taskRunId).toBe('new')
  })

  it.each([
    { whatIfScenarioId: 'scenario' },
    { whatIfId: 'scenario' },
    { whatIfTemplateId: 'gates' },
  ])('knows a what-if run of the answer of FEWS by %o', (whatIf) => {
    const answered = convertFewsPiTaskRunToTaskRun({
      id: 'what-if',
      workflowId: 'coastal',
      status: 'running',
      time0: new Date(later).toISOString(),
      ...whatIf,
    } as never)
    expect(findNewerRun(shown, [answered])).toBeUndefined()
  })

  it('finds nothing when the workflow of the runs is not known', () => {
    expect(
      findNewerRun([run()], [taskRun({ timeZeroTimestamp: later })]),
    ).toBeUndefined()
  })
})

describe('getRunKeys', () => {
  const run = (name: string, taskRunId?: string, isPreviousRun?: boolean) => ({
    name,
    taskRunId,
    isPreviousRun,
  })

  it('has the task run, also for a series that only has its number', () => {
    expect(
      getRunKeys(
        [run('Rain [1]', 'a'), run('Snow [1]'), run('Rain [2]')],
        'Model: [1] a\nModel: [2] b',
      ),
    ).toEqual(['a', 'a', '[2]'])
  })

  it('has the task run also when two runs have one number', () => {
    expect(getRunKeys([run('Rain [1]', 'a'), run('Rain [1]', 'b')])).toEqual([
      'a',
      'b',
    ])
  })

  it('leaves out the import of measurements beside numbered runs', () => {
    expect(
      getRunKeys([
        run('Measured', 'import'),
        run('Rain [1]', 'a'),
        run('Hindcast', 'a'),
        run('Rain', 'b', true),
      ]),
    ).toEqual([undefined, 'a', 'a', 'b'])
  })

  it('leaves out the import of measurements beside several numbered runs', () => {
    const items = [
      run('Measured', 'import'),
      run('Rain [1]', 'a'),
      run('Rain [2]', 'b'),
      run('Hindcast', 'b'),
    ]
    expect(getRunKeys(items)).toEqual([undefined, 'a', 'b', 'b'])
    // Also where the first run is not, as on another axis
    const legend = 'Model: [1] a\nModel: [2] b'
    expect(getRunKeys([items[0], items[2]], legend)).toEqual([undefined, 'b'])
  })

  it('has a run without a number beside one with a higher number', () => {
    expect(
      getRunKeys([run('Measured'), run('Rain', 'a'), run('Rain [2]', 'b')]),
    ).toEqual([undefined, 'a', 'b'])
    expect(
      getRunKeys([
        run('Rain', 'a'),
        run('Rain [2]', 'b'),
        run('Rain [3]', 'c'),
      ]),
    ).toEqual(['a', 'b', 'c'])
  })

  it('cannot tell an import from a run without numbers', () => {
    expect(getRunKeys([run('Measured', 'import'), run('Rain', 'a')])).toEqual([
      'import',
      'a',
    ])
  })
})

describe('getStyledRunKeys', () => {
  const item = (id: string, name: string, taskRunId?: string, of?: string) => ({
    id,
    name,
    taskRunId,
    previousRunOf: of,
    isPreviousRun: of !== undefined,
  })

  it('has no run that can be the import of measurements', () => {
    const items = [item('m', 'Measured', 'import'), item('q', 'Rain', 'a')]
    expect(getStyledRunKeys(items)).toEqual([undefined, undefined])
    // The previous run and its own one are runs for certain
    expect(getStyledRunKeys([...items, item('p', 'Rain', 'b', 'q')])).toEqual([
      undefined,
      'a',
      'b',
    ])
  })

  it('has the runs with series of one name, which look the same otherwise', () => {
    expect(
      getStyledRunKeys([
        item('m', 'Measured', 'import'),
        item('q', 'Rain', 'a'),
        item('r', 'Rain', 'b'),
      ]),
    ).toEqual([undefined, 'a', 'b'])
  })

  it('has the numbered runs', () => {
    expect(
      getStyledRunKeys([
        item('m', 'Measured', 'import'),
        item('q', 'Rain [1]', 'a'),
        item('r', 'Rain [2]', 'b'),
      ]),
    ).toEqual([undefined, 'a', 'b'])
  })
})
