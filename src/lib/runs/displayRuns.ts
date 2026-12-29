import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { TaskRun } from '@/lib/taskruns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { findRunIndex, getLegendRunIndexes, getNameIndexes } from './runIndex'

export { getLegendLineIndex, getLegendRunIndexes } from './runIndex'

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
  isWhatIf?: boolean
}

export interface DisplayRunsInput {
  series: Pick<ChartSeries, 'name' | 'taskRunId' | 'dataResources'>[]
  resources: Record<string, Series>
  /** Task runs the client knows; the ones that are not of the display are ignored */
  taskRuns?: TaskRun[]
  /** Task run ids of the display, e.g. from the actions response */
  taskRunIds?: string[]
  /**
   * The forecast legend of the backend, one line per run index. Only says
   * which numbers in series names are run indexes; T0 is never read from it.
   */
  forecastLegend?: string
  /**
   * The time series requests of the display. A request that names a task
   * run keeps giving the series of that run; another one gives the series of
   * the run that is current when it is sent.
   */
  requests?: { key?: string; request: string }[]
  /**
   * Whether `taskRuns` say if a run is current now. False for task runs
   * that nothing keeps up to date: they still give the name and T0.
   */
  hasStatus?: boolean
  /**
   * All task runs the client knows, also of other displays. Only to see
   * that a run of the display has a twin: another run of its workflow with
   * the same T0.
   */
  knownTaskRuns?: TaskRun[]
  workflowName?: (workflowId: string) => string | undefined
}

type RunSeries = DisplayRunsInput['series'][number]

interface RunLink {
  index: number | undefined
  taskRunId: string | undefined
  /** The forecast dates of the series; more than one is no T0 */
  t0s: Set<number>
  /**
   * The forecast dates of series whose request does not name a task run, each
   * with the module instances of those series
   */
  followingT0s: Map<number, Set<string>>
  /** A request of the series does not name a task run */
  follows: boolean
  modules: string[]
}

/**
 * The run index of a series: 2 for "Discharge [2] Forecast".
 *
 * See {@link findRunIndex}, which the tooltip of the legend uses too. A
 * series with a task run needs no legend for it.
 */
export function getRunIndex(
  series: Pick<RunSeries, 'name' | 'taskRunId'>,
  legendIndexes: Set<number>,
): number | undefined {
  const inLegend = findRunIndex(series.name, legendIndexes)
  if (inLegend !== undefined) return inLegend
  return series.taskRunId && legendIndexes.size === 0
    ? getNameIndexes(series.name).at(-1)
    : undefined
}

/** The name that a series has in each run: "Rain Forecast" for "Rain [2] Forecast" */
export function getNameWithoutRun(
  series: Pick<RunSeries, 'name' | 'taskRunId'>,
  forecastLegend?: string,
): string {
  const index = getRunIndex(series, getLegendRunIndexes(forecastLegend))
  return series.name.replace(`[${index}]`, '').replaceAll(/\s+/g, ' ').trim()
}

/**
 * What tells the runs of these series apart; undefined for a series that is not
 * of a run. As in the run line: the task run, or else the run index, which is
 * that of a task run when exactly one has it.
 *
 * FEWS also gives a task run to e.g. measurements, of their import. The backend
 * numbers the runs of a display, so beside run 1 a task run without an index is
 * not a run to compare with. With only higher ones it can be the current run.
 */
export function getRunKeys(
  series: Pick<ChartSeries, 'name' | 'taskRunId' | 'isPreviousRun'>[],
  forecastLegend?: string,
): (string | undefined)[] {
  const legendIndexes = getLegendRunIndexes(forecastLegend)
  const links = series.map(({ name, taskRunId, isPreviousRun }) => ({
    index: getRunIndex({ name, taskRunId }, legendIndexes),
    taskRunId: taskRunId || undefined,
    isPreviousRun,
  }))
  const taskRunsOfIndex = getTaskRunsOfIndex(links)
  const numbered = new Set(
    [...taskRunsOfIndex.values()].flatMap((ids) => [...ids]),
  )
  const hasFirst =
    legendIndexes.has(1) || links.some(({ index }) => index === 1)
  return links.map((link) => {
    const taskRunId = getLinkTaskRunId(link, taskRunsOfIndex)
    if (taskRunId) {
      return !hasFirst || link.isPreviousRun || numbered.has(taskRunId)
        ? taskRunId
        : undefined
    }
    return link.index === undefined ? undefined : `[${link.index}]`
  })
}

/**
 * As `getRunKeys`, of the runs that look different from each other. Without any
 * number a task run can as well be the import of measurements. Then these are
 * only the previous run with the one that it is compared with, and those with
 * series of one name, as nothing else tells these series apart.
 */
export function getStyledRunKeys(
  series: Pick<
    ChartSeries,
    'id' | 'name' | 'taskRunId' | 'isPreviousRun' | 'previousRunOf'
  >[],
  forecastLegend?: string,
): (string | undefined)[] {
  const keys = getRunKeys(series, forecastLegend)
  const legendIndexes = getLegendRunIndexes(forecastLegend)
  if (series.some((item) => getRunIndex(item, legendIndexes) !== undefined))
    return keys
  const sources = new Set(series.map(({ previousRunOf }) => previousRunOf))
  const keysOfName = new Map<string, Set<string | undefined>>()
  for (const [index, { name }] of series.entries())
    keysOfName.set(name, (keysOfName.get(name) ?? new Set()).add(keys[index]))
  const styled = new Set(
    keys.filter((_, index) => {
      const { id, name, isPreviousRun } = series[index]
      return isPreviousRun || sources.has(id) || keysOfName.get(name)!.size > 1
    }),
  )
  return keys.map((key) => (styled.has(key) ? key : undefined))
}

/**
 * Whether the configuration of a display has series of runs, before their
 * data is loaded.
 */
export function expectsDisplayRuns(
  series: Pick<RunSeries, 'name' | 'taskRunId'>[],
  forecastLegend?: string,
): boolean {
  const legendIndexes = getLegendRunIndexes(forecastLegend)
  return series.some(
    (item) =>
      item.taskRunId !== undefined ||
      getRunIndex(item, legendIndexes) !== undefined,
  )
}

/**
 * All task run ids that series of the display can be of: of the display
 * configuration and of its series.
 */
export function getDisplayTaskRunIds(
  input: Pick<DisplayRunsInput, 'series' | 'taskRunIds'>,
): string[] {
  const ids = new Set<string>(input.taskRunIds)
  for (const item of input.series) {
    if (item.taskRunId) ids.add(item.taskRunId)
  }
  return [...ids]
}

/** The links of the series, each with the task run that it is configured for */
function linkTaskRuns(input: DisplayRunsInput) {
  const links = mergeLinks(collectLinks(input))
  const displayTaskRunIds = getDisplayTaskRunIds(input)
  const taskRunById = new Map<string, TaskRun>()
  for (const taskRun of input.taskRuns ?? []) {
    if (
      displayTaskRunIds.includes(taskRun.taskRunId) &&
      !taskRunById.has(taskRun.taskRunId)
    ) {
      taskRunById.set(taskRun.taskRunId, taskRun)
    }
  }
  const taskRunByT0 = matchTaskRunsByT0(links, displayTaskRunIds, taskRunById)
  return links.map((link) => ({
    link,
    taskRun: link.taskRunId
      ? taskRunById.get(link.taskRunId)
      : taskRunByT0.get(link),
  }))
}

/**
 * The runs of the series of a display, the newest first.
 *
 * A series is of a run when its task run is known or its name has a run
 * index. T0 is the time zero of the task run, or else the forecast date of
 * the series. A forecast date alone does not make a series a forecast: it is
 * also set for series that are not of a run.
 *
 * A run only gets what is certain. Without a task run it has the module as
 * name and no status. An index that two runs would have is left out. Series
 * that can be of a newer run than the task run of the display configuration
 * are a run without task run, see {@link getNewerT0s}; the configured run is
 * only there when series still have its T0.
 */
export function getDisplayRuns(input: DisplayRunsInput): DisplayRun[] {
  const runs: DisplayRun[] = []
  const newer = new Map<string, NewerRun>()
  for (const { link, taskRun } of linkTaskRuns(input)) {
    const newerT0s = taskRun ? getNewerT0s(link, taskRun) : []
    addNewerRuns(newer, link, newerT0s)
    const isReplaced = newerT0s.length > 0
    if (isReplaced && !link.t0s.has(taskRun!.timeZeroTimestamp)) continue
    const t0 = taskRun?.timeZeroTimestamp ?? getLinkT0(link)
    if (t0 === undefined || !Number.isFinite(t0)) continue

    const taskRunId = taskRun?.taskRunId ?? link.taskRunId
    runs.push({
      key: taskRunId ?? `${link.index}:${t0}`,
      index: link.index,
      taskRunId,
      isWhatIf: taskRun?.isWhatIf,
      workflowId: taskRun?.workflowId,
      name: getRunName(link, taskRun, input.workflowName),
      t0: new Date(t0),
      // "Current" can be an answer from before the newer series
      isCurrent:
        isReplaced && taskRun!.isCurrent
          ? undefined
          : getStatus(link, taskRun, input),
    })
  }

  for (const [key, { index, t0, modules }] of newer) {
    // Also series of the display that have no task run can be of it
    if (runs.some((run) => run.key === key)) continue
    const name = [...modules].join(', ')
    runs.push({
      key,
      index,
      taskRunId: undefined,
      workflowId: undefined,
      name,
      t0: new Date(t0),
      isCurrent: undefined,
    })
  }

  return withoutAmbiguousIndexes(runs).toSorted(
    (a, b) =>
      b.t0.getTime() - a.t0.getTime() ||
      (a.index ?? Infinity) - (b.index ?? Infinity),
  )
}

/**
 * The task runs of the display of which the loaded series can be of a newer
 * run by now.
 */
export function getReplacedRunIds(input: DisplayRunsInput): string[] {
  return linkTaskRuns(input).flatMap(({ link, taskRun }) =>
    taskRun && getNewerT0s(link, taskRun).length > 0 ? [taskRun.taskRunId] : [],
  )
}

/**
 * The forecast dates of series that can be of a newer run than the task run of
 * the display configuration.
 *
 * The series are loaded again every minute, the configuration is not. A
 * request that does not name a task run then gives the series of the run
 * that is current by now. A forecast date after T0 of the configured run
 * says so; the configured name, T0 and status are then of another run.
 */
function getNewerT0s(link: RunLink, taskRun: TaskRun): number[] {
  return [...link.followingT0s.keys()].filter(
    (t0) => t0 > taskRun.timeZeroTimestamp,
  )
}

/** A run that is only known from the series that are drawn */
interface NewerRun {
  index: number | undefined
  t0: number
  modules: Set<string>
}

/** One run per index and T0, as for other series without a task run */
function addNewerRuns(
  newer: Map<string, NewerRun>,
  { index, followingT0s }: RunLink,
  t0s: number[],
): void {
  for (const t0 of t0s) {
    const key = `${index}:${t0}`
    const modules = new Set([
      ...(newer.get(key)?.modules ?? []),
      ...followingT0s.get(t0)!,
    ])
    newer.set(key, { index, t0, modules })
  }
}

/**
 * Whether the run is current, when that is known and says something about
 * the series that are shown.
 *
 * A request that does not name a task run gives the series of the current
 * run. When the configured run is no longer current and another, current
 * run of its workflow has the same T0, the series can be of that one, and
 * nothing in them tells the two apart: no status then. Without such a run
 * the series are of the configured run, and "Non-current" stays.
 */
function getStatus(
  link: RunLink,
  taskRun: TaskRun | undefined,
  input: DisplayRunsInput,
): boolean | undefined {
  if (!taskRun || input.hasStatus === false) return undefined
  if (taskRun.isCurrent || !link.follows) return taskRun.isCurrent
  const hasCurrentTwin = [
    ...(input.taskRuns ?? []),
    ...(input.knownTaskRuns ?? []),
  ].some(
    (other) =>
      other.taskRunId !== taskRun.taskRunId &&
      other.workflowId === taskRun.workflowId &&
      other.timeZeroTimestamp === taskRun.timeZeroTimestamp &&
      other.isCurrent,
  )
  return hasCurrentTwin ? undefined : false
}

/**
 * The number of run indexes the series of a display have. With more than
 * one, a run is shown with its index, also when it is the only one in the
 * line.
 */
export function countRunIndexes(
  series: Pick<RunSeries, 'name' | 'taskRunId'>[],
  forecastLegend?: string,
): number {
  const legendIndexes = getLegendRunIndexes(forecastLegend)
  const indexes = new Set<number>()
  for (const item of series) {
    const index = getRunIndex(item, legendIndexes)
    if (index !== undefined) indexes.add(index)
  }
  return indexes.size
}

const TASK_RUN_PARAMETER = /[?&]taskRunIds?=([^&#]*)/gi

/** Whether a time series request names a task run, and this one if given. */
function requestNamesTaskRun(request: string, taskRunId?: string): boolean {
  const named = [...request.matchAll(TASK_RUN_PARAMETER)].flatMap((match) =>
    decodeURIComponent(match[1]).split(','),
  )
  return taskRunId ? named.includes(taskRunId) : named.some(Boolean)
}

/** An index says which run a series is of, so two runs cannot have it. */
function withoutAmbiguousIndexes(runs: DisplayRun[]): DisplayRun[] {
  const count = new Map<number, number>()
  for (const run of runs) {
    if (run.index !== undefined) {
      count.set(run.index, (count.get(run.index) ?? 0) + 1)
    }
  }
  return runs.map((run) =>
    run.index !== undefined && count.get(run.index)! > 1
      ? { ...run, index: undefined }
      : run,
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
 * shown runs of that workflow. A what-if run is not a newer forecast.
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
      return (
        !candidate.isWhatIf &&
        t0 !== undefined &&
        candidate.timeZeroTimestamp > t0
      )
    })
    .toSorted((a, b) => b.timeZeroTimestamp - a.timeZeroTimestamp)[0]
}

/**
 * The loaded series per request key. Ensemble members and series of a grid
 * request have a key of their own: the request key and a part in brackets.
 */
function groupResources(
  resources: Record<string, Series>,
): Map<string, Series[]> {
  const groups = new Map<string, Series[]>()
  for (const [key, resource] of Object.entries(resources)) {
    const bracket = key.indexOf('[')
    const requestKey =
      resource.ensemble?.requestKey ??
      (bracket > 0 ? key.slice(0, bracket) : key)
    const group = groups.get(requestKey)
    if (group) group.push(resource)
    else groups.set(requestKey, [resource])
  }
  return groups
}

function collectLinks(input: DisplayRunsInput): RunLink[] {
  const legendIndexes = getLegendRunIndexes(input.forecastLegend)
  const groups = groupResources(input.resources)
  const requests = new Map<string, string>()
  for (const { key, request } of input.requests ?? []) {
    if (key) requests.set(key, request)
  }
  // A series of a grid request has the key of the request and a number
  const requestOf = (id: string) => {
    const bracket = id.endsWith(']') ? id.lastIndexOf('[') : -1
    return requests.get(id) ?? requests.get(id.slice(0, Math.max(bracket, 0)))
  }
  return input.series.flatMap((item) => {
    const index = getRunIndex(item, legendIndexes)
    if (index === undefined && item.taskRunId === undefined) return []
    const resources = item.dataResources.flatMap(
      (id) =>
        (input.resources[id] ? [input.resources[id]] : groups.get(id)) ?? [],
    )
    const namesTaskRun = item.dataResources.every((id) =>
      requestNamesTaskRun(requestOf(id) ?? '', item.taskRunId),
    )
    const link: RunLink = {
      index,
      taskRunId: item.taskRunId,
      t0s: new Set(),
      followingT0s: new Map(),
      follows: !namesTaskRun,
      modules: [],
    }
    addHeaders(link, resources)
    // Not loaded: only a run when the display configuration names it and
    // its request can only give the series of that run
    if (resources.length === 0 && !(item.taskRunId && namesTaskRun)) return []
    // The series of one item with a task run are one run; without, one per T0
    if (item.taskRunId || link.t0s.size <= 1) return [link]
    return [...link.t0s].map((t0) => ({
      ...link,
      t0s: new Set([t0]),
      followingT0s: new Map([[t0, new Set(link.modules)]]),
    }))
  })
}

/** Adds the forecast dates and module instances of the series to their link */
function addHeaders(link: RunLink, resources: Series[]): void {
  for (const { header } of resources) {
    const modules = header.source ? [header.source] : []
    const t0 = header.forecastDate?.getTime()
    if (t0 !== undefined) {
      link.t0s.add(t0)
      if (link.follows) addModules(link.followingT0s, t0, modules)
    }
    link.modules = [...new Set([...link.modules, ...modules])]
  }
}

/** Adds to the module instances of a forecast date, without changing a set */
function addModules(
  modulesOfT0: RunLink['followingT0s'],
  t0: number,
  modules: Iterable<string>,
): void {
  modulesOfT0.set(t0, new Set([...(modulesOfT0.get(t0) ?? []), ...modules]))
}

/** The task runs per run index, of the series that have both. */
function getTaskRunsOfIndex(
  links: Pick<RunLink, 'index' | 'taskRunId'>[],
): Map<number, Set<string>> {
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
  link: Pick<RunLink, 'index' | 'taskRunId'>,
  taskRunsOfIndex: Map<number, Set<string>>,
): string | undefined {
  if (link.taskRunId || link.index === undefined) return link.taskRunId
  const ids = taskRunsOfIndex.get(link.index)
  return ids?.size === 1 ? [...ids][0] : undefined
}

function getLinkT0(link: RunLink): number | undefined {
  return link.t0s.size === 1 ? [...link.t0s][0] : undefined
}

/** One link per run: per task run, or else per run index and T0. */
function mergeLinks(links: RunLink[]): RunLink[] {
  const taskRunsOfIndex = getTaskRunsOfIndex(links)
  const merged = new Map<string, RunLink>()
  for (const link of links) {
    const taskRunId = getLinkTaskRunId(link, taskRunsOfIndex)
    const key = taskRunId
      ? `run:${taskRunId}`
      : `${link.index}:${getLinkT0(link)}`
    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, {
        ...link,
        taskRunId,
        t0s: new Set(link.t0s),
        followingT0s: new Map(link.followingT0s),
        modules: [...link.modules],
      })
      continue
    }
    existing.index ??= link.index
    link.t0s.forEach((t0) => existing.t0s.add(t0))
    link.followingT0s.forEach((modules, t0) =>
      addModules(existing.followingT0s, t0, modules),
    )
    existing.follows ||= link.follows
    existing.modules = [...new Set([...existing.modules, ...link.modules])]
  }
  return [...merged.values()]
}

/**
 * Finds the task run of the runs without one by T0.
 *
 * Only when all task runs of the display are known: with one of them
 * missing, the one with this T0 can be another than the one that fits. A
 * run gets a task run when that is the only one left with its T0, and no
 * other run has the same T0.
 */
function matchTaskRunsByT0(
  links: RunLink[],
  displayTaskRunIds: string[],
  taskRunById: Map<string, TaskRun>,
): Map<RunLink, TaskRun> {
  const matches = new Map<RunLink, TaskRun>()
  if (displayTaskRunIds.some((id) => !taskRunById.has(id))) return matches

  const linkedIds = new Set(links.map((link) => link.taskRunId))
  const free = [...taskRunById.values()].filter(
    (taskRun) => !linkedIds.has(taskRun.taskRunId),
  )
  const unlinked = links.filter((link) => link.taskRunId === undefined)
  for (const link of unlinked) {
    const t0 = getLinkT0(link)
    if (t0 === undefined) continue
    const candidates = free.filter(
      (taskRun) => taskRun.timeZeroTimestamp === t0,
    )
    const rivals = unlinked.filter((other) => getLinkT0(other) === t0)
    if (candidates.length === 1 && rivals.length === 1) {
      matches.set(link, candidates[0])
    }
  }
  return matches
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
