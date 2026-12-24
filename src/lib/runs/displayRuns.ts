import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { TaskRun } from '@/lib/taskruns'
import type { Series } from '@/lib/timeseries/timeSeries'

/** A run of a model or workflow that made series of a display */
export interface DisplayRun {
  key: string
  /** The number in the series names, e.g. 1 for "Water level [1]" */
  index?: number
  taskRunId?: string
  workflowId?: string
  /** Name of the workflow, or else the module instances of the series */
  name: string
  t0: Date
  /** Unknown when the task run of the series is not known */
  isCurrent?: boolean
}

export interface DisplayRunsInput {
  series: Pick<ChartSeries, 'name' | 'taskRunId' | 'dataResources'>[]
  resources: Record<string, Series>
  /** Task runs the client knows; the ones that are not of the display are ignored */
  taskRuns?: TaskRun[]
  /** Task run ids of the display, e.g. from the actions response */
  taskRunIds?: string[]
  workflowName?: (workflowId: string) => string | undefined
}

interface RunLink {
  index: number | undefined
  taskRunId: string | undefined
  t0: number | undefined
  modules: string[]
}

const RUN_INDEX = /\[(\d+)\]/

/** The run index of a series name: 2 for "Discharge [2] Forecast" */
export function getRunIndex(name: string): number | undefined {
  const match = RUN_INDEX.exec(name)
  return match ? Number(match[1]) : undefined
}

/**
 * Whether the configuration of a display has series of runs, before their
 * data is loaded.
 */
export function expectsDisplayRuns(
  series: Pick<ChartSeries, 'name' | 'taskRunId'>[],
): boolean {
  return series.some(
    (item) =>
      item.taskRunId !== undefined || getRunIndex(item.name) !== undefined,
  )
}

/**
 * All task run ids that series of the display can be of: from the display
 * configuration and from the time series responses.
 */
export function getDisplayTaskRunIds(
  input: Pick<DisplayRunsInput, 'series' | 'resources' | 'taskRunIds'>,
): string[] {
  const ids = new Set<string>(input.taskRunIds)
  for (const item of input.series) {
    if (item.taskRunId) ids.add(item.taskRunId)
    for (const resource of findResources(item.dataResources, input.resources)) {
      resource.header.taskRunIds?.forEach((id) => ids.add(id))
    }
  }
  return [...ids]
}

/**
 * The runs of the series of a display, the newest first.
 *
 * A series is of a run when its name has a run index or its task run is
 * known. T0 is the time zero of the task run, or else the forecast date of
 * the series. A forecast date alone does not make a series a forecast: it is
 * also set for series that are not of a run.
 */
export function getDisplayRuns(input: DisplayRunsInput): DisplayRun[] {
  const links = mergeLinks(collectLinks(input))
  const displayTaskRunIds = new Set(getDisplayTaskRunIds(input))
  const taskRuns = (input.taskRuns ?? []).filter((taskRun) =>
    displayTaskRunIds.has(taskRun.taskRunId),
  )
  const linkedIds = new Set(links.map((link) => link.taskRunId))

  const runs: DisplayRun[] = []
  for (const link of links) {
    const taskRun =
      taskRuns.find((candidate) => candidate.taskRunId === link.taskRunId) ??
      findTaskRunByT0(link, taskRuns, linkedIds)
    const t0 = taskRun?.timeZeroTimestamp ?? link.t0
    if (t0 === undefined || !Number.isFinite(t0)) continue

    const taskRunId = taskRun?.taskRunId ?? link.taskRunId
    runs.push({
      key: taskRunId ?? `${link.index}:${t0}`,
      index: link.index,
      taskRunId,
      workflowId: taskRun?.workflowId,
      name: getRunName(link, taskRun, input.workflowName),
      t0: new Date(t0),
      isCurrent: taskRun?.isCurrent,
    })
  }

  return runs.toSorted(
    (a, b) =>
      b.t0.getTime() - a.t0.getTime() ||
      (a.index ?? Infinity) - (b.index ?? Infinity),
  )
}

export interface ShownDisplayRuns {
  /** The newest and the oldest run */
  shown: DisplayRun[]
  /** The number of runs between them */
  hiddenCount: number
}

/** Picks the runs for a line with room for two: the newest and the oldest. */
export function selectShownRuns(runs: DisplayRun[]): ShownDisplayRuns {
  if (runs.length <= 2) return { shown: runs, hiddenCount: 0 }
  return { shown: [runs[0], runs.at(-1)!], hiddenCount: runs.length - 2 }
}

export type RunAgeUnit = 'minutes' | 'hours' | 'days'

export interface RunAge {
  value: number
  unit: RunAgeUnit
  /** T0 is later than now */
  ahead: boolean
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** The age of a run in one unit: minutes below 1 h, hours below 2 d. */
export function getRunAge(t0: Date, now: Date): RunAge {
  const difference = now.getTime() - t0.getTime()
  const ahead = difference < 0
  const duration = Math.abs(difference)
  if (duration < HOUR) {
    return { value: Math.floor(duration / MINUTE), unit: 'minutes', ahead }
  }
  if (duration < 2 * DAY) {
    return { value: Math.floor(duration / HOUR), unit: 'hours', ahead }
  }
  return { value: Math.floor(duration / DAY), unit: 'days', ahead }
}

/**
 * The newest task run of a workflow of the shown runs that is later than the
 * shown runs of that workflow.
 */
export function findNewerRun(
  runs: DisplayRun[],
  candidates: TaskRun[],
): TaskRun | undefined {
  const newestT0 = new Map<string, number>()
  for (const run of runs) {
    if (!run.workflowId) continue
    const t0 = run.t0.getTime()
    newestT0.set(
      run.workflowId,
      Math.max(t0, newestT0.get(run.workflowId) ?? t0),
    )
  }

  return candidates
    .filter((candidate) => {
      const t0 = newestT0.get(candidate.workflowId)
      return t0 !== undefined && candidate.timeZeroTimestamp > t0
    })
    .toSorted((a, b) => b.timeZeroTimestamp - a.timeZeroTimestamp)[0]
}

function findResources(
  ids: string[],
  resources: Record<string, Series>,
): Series[] {
  return ids.flatMap((id) => {
    const direct = resources[id]
    if (direct) return [direct]
    // Ensemble members and series of a grid request have a key of their own
    return Object.entries(resources)
      .filter(
        ([key, resource]) =>
          resource.ensemble?.requestKey === id || key.startsWith(`${id}[`),
      )
      .map(([, resource]) => resource)
  })
}

function collectLinks(input: DisplayRunsInput): RunLink[] {
  return input.series.flatMap((item) =>
    collectSeriesLinks(
      item,
      findResources(item.dataResources, input.resources),
    ),
  )
}

function collectSeriesLinks(
  item: DisplayRunsInput['series'][number],
  resources: Series[],
): RunLink[] {
  const index = getRunIndex(item.name)
  if (resources.length === 0) {
    // Not loaded, but the display configuration names the task run
    return item.taskRunId
      ? [{ index, taskRunId: item.taskRunId, t0: undefined, modules: [] }]
      : []
  }
  return resources.flatMap(({ header }) => {
    const taskRunId =
      item.taskRunId ??
      (header.taskRunIds?.length === 1 ? header.taskRunIds[0] : undefined)
    if (index === undefined && taskRunId === undefined) return []
    return [
      {
        index,
        taskRunId,
        t0: header.forecastDate?.getTime(),
        modules: header.source ? [header.source] : [],
      },
    ]
  })
}

/** The task runs per run index, of the series that have both. */
function getTaskRunsOfIndex(links: RunLink[]): Map<number, Set<string>> {
  const taskRunsOfIndex = new Map<number, Set<string>>()
  for (const link of links) {
    if (link.index === undefined || !link.taskRunId) continue
    const ids = taskRunsOfIndex.get(link.index) ?? new Set()
    ids.add(link.taskRunId)
    taskRunsOfIndex.set(link.index, ids)
  }
  return taskRunsOfIndex
}

/**
 * The task run of a series: its own, or else the task run of its run index
 * when that index has exactly one.
 */
function getLinkTaskRunId(
  link: RunLink,
  taskRunsOfIndex: Map<number, Set<string>>,
): string | undefined {
  if (link.taskRunId || link.index === undefined) return link.taskRunId
  const ids = taskRunsOfIndex.get(link.index)
  return ids?.size === 1 ? [...ids][0] : undefined
}

/** One link per run: per task run, or else per run index and T0. */
function mergeLinks(links: RunLink[]): RunLink[] {
  const taskRunsOfIndex = getTaskRunsOfIndex(links)
  const merged = new Map<string, RunLink>()
  for (const link of links) {
    const taskRunId = getLinkTaskRunId(link, taskRunsOfIndex)
    const key = taskRunId ? `run:${taskRunId}` : `${link.index}:${link.t0}`
    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, { ...link, taskRunId, modules: [...link.modules] })
      continue
    }
    existing.index ??= link.index
    existing.t0 ??= link.t0
    existing.modules = [...new Set([...existing.modules, ...link.modules])]
  }
  return [...merged.values()]
}

/** The only task run of the display with this T0 that no other run has. */
function findTaskRunByT0(
  link: RunLink,
  taskRuns: TaskRun[],
  linkedIds: Set<string | undefined>,
): TaskRun | undefined {
  if (link.taskRunId !== undefined || link.t0 === undefined) return undefined
  const matches = taskRuns.filter(
    (taskRun) =>
      taskRun.timeZeroTimestamp === link.t0 &&
      !linkedIds.has(taskRun.taskRunId),
  )
  return matches.length === 1 ? matches[0] : undefined
}

function getRunName(
  link: RunLink,
  taskRun: TaskRun | undefined,
  workflowName: DisplayRunsInput['workflowName'],
): string {
  if (taskRun) {
    return workflowName?.(taskRun.workflowId) ?? taskRun.workflowId
  }
  return link.modules.join(', ')
}
