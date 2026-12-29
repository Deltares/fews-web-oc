import {
  DocumentFormat,
  PiWebserviceProvider,
  type TaskRunsFilter,
} from '@deltares/fews-pi-requests'
import type { Layer } from '@deltares/fews-wms-requests'
import {
  computed,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { getSumStart } from '@/lib/map/keptPicture'
import type { ModelRun } from '@/lib/runs/previousRun'
import {
  getRunNotice,
  type OutputTimes,
  type ShownRun,
} from '@/lib/runs/shownRun'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  convertFewsPiTaskRunToTaskRun,
  filterKnownTaskStatus,
} from '@/lib/taskruns/convert'
import { getWhatIfScenarioId } from '@/lib/taskruns/whatIf'
import { getRunStart } from '@/lib/time/dataInfo'
import { configManager } from '@/services/application-config'
import { useRefreshCoordinator } from '@/services/useRefreshCoordinator'
import { useAvailableWhatIfTemplatesStore } from '@/stores/availableWhatIfTemplates'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useTaskRunsStore } from '@/stores/taskRuns'

/** What a map shows */
export interface ShownPicture {
  /** Undefined for the current run */
  taskRunId?: string
  time?: Date
  /** What FEWS says of the layer of this run */
  data?: Layer
  /** The period of a sum, as the map asks for it */
  sum?: string
  /** A kept picture of a run that is gone: no id, and no longer current */
  formerRun?: { timeZero?: Date }
}

interface Options {
  nodeId: MaybeRefOrGetter<string | undefined>
  layerName: MaybeRefOrGetter<string>
  shown: MaybeRefOrGetter<ShownPicture | undefined>
  /** Runs that the map can show next, to know of them by then */
  otherTaskRunIds: MaybeRefOrGetter<(string | undefined)[]>
}

/**
 * What a map has to say about the run of its picture. The task runs are asked
 * for here, and again with each refresh: the copies of the panels can be old,
 * and a run that was current when it was chosen can be replaced since.
 */
export function useRunNotice(options: Options) {
  const taskRunsStore = useTaskRunsStore()
  const workflowsStore = useAvailableWorkflowsStore()

  /** As last answered, by id */
  const runs = shallowRef<ReadonlyMap<string, ModelRun>>(new Map())
  useTaskRunsRequest(
    () => {
      const ids = [
        toValue(options.shown)?.taskRunId,
        ...toValue(options.otherTaskRunIds),
      ].filter((id): id is string => id !== undefined)
      const taskRunIds = [...new Set(ids)].toSorted((a, b) =>
        a.localeCompare(b),
      )
      return taskRunIds.length > 0 ? { taskRunIds } : undefined
    },
    (answer, { taskRunIds }) => {
      const next = new Map(runs.value)
      // A run that was not current stays so when FEWS no longer tells of it
      for (const id of [taskRunIds ?? []].flat()) {
        if (next.get(id)?.current !== false) next.delete(id)
      }
      for (const run of answer) next.set(run.id, run)
      runs.value = next
      taskRunsStore.renewTaskRuns(
        filterKnownTaskStatus(answer).map((run) =>
          convertFewsPiTaskRunToTaskRun(run),
        ),
      )
    },
  )

  // Only where there are what-if runs does the current run of a map matter
  const current = shallowRef<{ nodeId: string; runs: ModelRun[] }>()
  useTaskRunsRequest(
    () => {
      const nodeId = toValue(options.nodeId)
      const hasWhatIfs =
        workflowsStore.whatIfTemplateIds.length > 0 ||
        [...runs.value.values()].some(isWhatIf)
      return nodeId && toValue(options.shown) && hasWhatIfs
        ? { topologyNodeId: nodeId, onlyCurrent: true }
        : undefined
    },
    (answer, { topologyNodeId }) => {
      current.value = { nodeId: topologyNodeId!, runs: answer }
    },
  )
  const currentRunsOfLayer = computed(() => {
    if (current.value?.nodeId !== toValue(options.nodeId)) return []
    const layerName = toValue(options.layerName)
    return (current.value?.runs ?? []).filter(
      (run) =>
        run.current && run.topologyAssociations?.layerIds?.includes(layerName),
    )
  })
  const hasOnlyScenarios = computed(
    () =>
      currentRunsOfLayer.value.length > 0 &&
      currentRunsOfLayer.value.every(isWhatIf),
  )

  function describe(run: ModelRun): ShownRun {
    const workflow = workflowsStore.byId(run.workflowId)
    const isScenario = isWhatIf(run)
    return {
      isCurrent: run.current,
      timeZero: parseTime(run.time0),
      isWhatIf: isScenario,
      workflow: workflow?.name,
      name: isScenario
        ? run.description ||
          // Only asked for where there is a what-if run to name
          useAvailableWhatIfTemplatesStore().byId(
            run.whatIfTemplateId || workflow?.whatIfTemplateId,
          )?.name
        : undefined,
    }
  }

  /**
   * Whether the picture can be of this run. A layer that the run did not make,
   * such as observed rain, has nothing to do with it
   */
  function isRunOfPicture(
    timeZero: Date | undefined,
    layerIds: string[] | undefined,
    data: Layer | undefined,
  ): boolean {
    if (layerIds && !layerIds.includes(toValue(options.layerName))) return false
    const dataStart = getRunStart(data)
    if (dataStart) {
      return !timeZero || dataStart.getTime() === timeZero.getTime()
    }
    // A layer without a run has no T0
    return !!layerIds || !data
  }

  /** Only of a layer that the run is known to have made */
  function getOutput(run: ModelRun): OutputTimes | undefined {
    const layerIds = getLayerIds(run)
    if (!layerIds?.includes(toValue(options.layerName))) return undefined
    return {
      start: parseTime(run.outputStartTime),
      end: parseTime(run.outputEndTime),
    }
  }

  /** The current run of the picture, when there is no doubt which it is */
  function findCurrentRun(data: Layer | undefined): ShownRun | undefined {
    const timeZero = getRunStart(data)
    const matches = currentRunsOfLayer.value.filter(
      (run) => parseTime(run.time0)?.getTime() === timeZero?.getTime(),
    )
    if (matches.length === 1) return describe(matches[0])
    // Which what-if it is, is not known
    return matches.length > 1 && matches.every(isWhatIf)
      ? { isCurrent: true, isWhatIf: true, timeZero }
      : undefined
  }

  /** As long as FEWS has not answered, what the panel knew of the run */
  function describeCopy(
    taskRunId: string,
    data: Layer | undefined,
  ): ShownRun | undefined {
    const copy = taskRunsStore.getTaskRunById(taskRunId)
    const timeZero = copy && new Date(copy.timeZeroTimestamp)
    if (!isRunOfPicture(timeZero, undefined, data)) return undefined
    // Only "not current" is taken from it: a run does not become current
    return {
      timeZero: timeZero ?? getRunStart(data),
      ...(copy?.isCurrent === false && {
        isCurrent: false,
        workflow: workflowsStore.byId(copy.workflowId)?.name,
      }),
    }
  }

  const shownRun = computed<ShownRun | undefined>(() => {
    const shown = toValue(options.shown)
    if (!shown) return undefined
    if (shown.formerRun) return { isCurrent: false, ...shown.formerRun }
    const { taskRunId, data } = shown
    if (taskRunId === undefined) return findCurrentRun(data)
    const run = runs.value.get(taskRunId)
    if (!run) return describeCopy(taskRunId, data)
    const layerIds = getLayerIds(run)
    return isRunOfPicture(parseTime(run.time0), layerIds, data)
      ? { ...describe(run), output: getOutput(run) }
      : undefined
  })

  const notice = computed(() => {
    const shown = toValue(options.shown)
    const run = shownRun.value
    // Without a run that fits the picture, nothing is said of one
    if (!shown || !run) return undefined
    const { time, sum } = shown
    return getRunNotice({
      run,
      isPicked: shown.taskRunId !== undefined || !!shown.formerRun,
      hasOnlyScenarios: hasOnlyScenarios.value,
      time,
      from: time && sum ? getSumStart(sum, time, run.timeZero) : time,
    })
  })

  /**
   * The picked run is not current, and the layer is of another run than it:
   * nothing is said of the run itself
   */
  const isOfOtherRun = computed(() => {
    const shown = toValue(options.shown)
    if (!shown?.taskRunId) return false
    const run = runs.value.get(shown.taskRunId)
    if (run?.current !== false) return false
    const layerIds = getLayerIds(run)
    if (layerIds && !layerIds.includes(toValue(options.layerName))) return false
    const timeZero = parseTime(run.time0)?.getTime()
    const dataStart = getRunStart(shown.data)?.getTime()
    return !!timeZero && !!dataStart && timeZero !== dataStart
  })

  /** Of the runs that were asked for, those that are known not to be current */
  const nonCurrentIds = computed(() =>
    [...runs.value.values()]
      .filter((run) => run.current === false)
      .map(({ id }) => id),
  )

  /** Of the run of the picture, see `ShownRun` */
  const output = computed(() => shownRun.value?.output)

  return { notice, output, nonCurrentIds, isOfOtherRun }
}

/** Undefined when the run names no layers: then they are not known */
function getLayerIds(run: ModelRun): string[] | undefined {
  const layerIds = run.topologyAssociations?.layerIds
  return layerIds?.length ? layerIds : undefined
}

function isWhatIf(run: ModelRun): boolean {
  return !!(getWhatIfScenarioId(run) || run.whatIfTemplateId)
}

function parseTime(value: string | undefined): Date | undefined {
  const date = new Date(value ?? '')
  return Number.isNaN(date.getTime()) ? undefined : date
}

/**
 * Asks for task runs when the filter changes, and again when the data of the
 * map is asked for again. Without an answer the former one stays.
 */
function useTaskRunsRequest(
  filter: () => TaskRunsFilter | undefined,
  onAnswer: (runs: ModelRun[], filter: TaskRunsFilter) => void,
) {
  let lastRequest = 0

  async function load() {
    const asked = filter()
    const request = ++lastRequest
    if (!asked) return
    try {
      const provider = new PiWebserviceProvider(
        configManager.get('VITE_FEWS_WEBSERVICES_URL'),
        { transformRequestFn: createTransformRequestFn() },
      )
      const { taskRuns } = await provider.getTaskRuns({
        ...asked,
        documentFormat: DocumentFormat.PI_JSON,
      })
      if (request === lastRequest) onAnswer(taskRuns ?? [], asked)
    } catch (error) {
      console.error(error)
    }
  }

  watch(() => JSON.stringify(filter()), load, { immediate: true })
  useRefreshCoordinator(load, {
    policies: ['onSystemTick', 'onVisibilityResume'],
  })
}
