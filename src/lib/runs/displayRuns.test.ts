import { describe, expect, it } from 'vitest'
import { TaskStatus, type TaskRun } from '@/lib/taskruns'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import {
  expectsDisplayRuns,
  findNewerRun,
  getDisplayRuns,
  getDisplayTaskRunIds,
  getRunAge,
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
  it('reads the number in brackets of a series name', () => {
    expect(getRunIndex('Water level [2] Forecast')).toBe(2)
    expect(getRunIndex('Water level observed')).toBeUndefined()
  })
})

describe('expectsDisplayRuns', () => {
  it('is true for a series with a run index or a task run', () => {
    expect(expectsDisplayRuns([{ name: 'Level [1]' }])).toBe(true)
    expect(expectsDisplayRuns([{ name: 'Level', taskRunId: 'run-a' }])).toBe(
      true,
    )
    expect(expectsDisplayRuns([{ name: 'Level' }])).toBe(false)
    expect(expectsDisplayRuns([])).toBe(false)
  })
})

describe('getDisplayRuns', () => {
  it('has no runs for a display without series or without data', () => {
    expect(getDisplayRuns({ series: [], resources: {} })).toEqual([])
    expect(
      getDisplayRuns({ series: [item('Level [1]', 'a')], resources: {} }),
    ).toEqual([])
  })

  it('does not take a forecast date alone for a run', () => {
    const runs = getDisplayRuns({
      series: [item('Level observed', 'a')],
      resources: { a: resource({ forecastDate: T0, source: 'Import' }) },
    })
    expect(runs).toEqual([])
  })

  it('uses the forecast date and module of an indexed series', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1] Forecast', 'a')],
      resources: { a: resource({ forecastDate: T0, source: 'CoastalFc' }) },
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

  it('leaves out an indexed series without forecast date or task run', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a')],
      resources: { a: resource({ source: 'CoastalFc' }) },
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
      resources: {},
      taskRuns: [taskRun()],
    })
    expect(runs[0].name).toBe('coastal')
  })

  it('uses the only task run of a time series response', () => {
    const runs = getDisplayRuns({
      series: [item('Level', 'a')],
      resources: {
        a: resource({ forecastDate: T0, taskRunIds: ['run-a'] }),
      },
      taskRuns: [taskRun()],
    })
    expect(runs.map((r) => r.taskRunId)).toEqual(['run-a'])
    expect(runs[0].isCurrent).toBe(true)
  })

  it('finds the task run of the display by T0 when only one fits', () => {
    const input = {
      series: [item('Level [1]', 'a'), item('Level [2]', 'b')],
      resources: {
        a: resource({ forecastDate: T0 }),
        b: resource({ forecastDate: EARLIER }),
      },
      taskRunIds: ['run-a', 'run-b', 'run-c'],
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

  it('ignores task runs that are not of the display', () => {
    const runs = getDisplayRuns({
      series: [item('Level [1]', 'a')],
      resources: { a: resource({ forecastDate: T0 }) },
      taskRuns: [taskRun()],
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
    })
    expect(runs).toHaveLength(1)
    expect(runs[0].name).toBe('Ens')
  })
})

describe('getDisplayTaskRunIds', () => {
  it('collects the ids of the display, the series and the responses', () => {
    expect(
      getDisplayTaskRunIds({
        series: [item('Level [1]', 'a', 'run-a'), item('Level [2]', 'b')],
        resources: { b: resource({ taskRunIds: ['run-b', 'run-a'] }) },
        taskRunIds: ['run-c'],
      }),
    ).toEqual(['run-c', 'run-a', 'run-b'])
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

  it('finds nothing when the workflow of the runs is not known', () => {
    expect(
      findNewerRun([run()], [taskRun({ timeZeroTimestamp: later })]),
    ).toBeUndefined()
  })
})
