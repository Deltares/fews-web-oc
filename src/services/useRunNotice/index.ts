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
import type { ModelRun } from '@/lib/runs/previousRun'
import {
  getRunNotice,
  type OutputTimes,
  type ShownRun,
} from '@/lib/runs/shownRun'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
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
      for (const id of [taskRunIds ?? []].flat()) next.delete(id)
      for (const run of answer) next.set(run.id, run)
      runs.value = next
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

  /** Without what the run made, nothing is claimed about its times */
  function getOutput(
    run: ModelRun,
    data: Layer | undefined,
  ): OutputTimes | undefined {
    const layerIds = run.topologyAssociations?.layerIds
    const isOfRun = layerIds
      ? layerIds.includes(toValue(options.layerName))
      : getRunStart(data)?.getTime() === parseTime(run.time0)?.getTime()
    return isOfRun
      ? {
          start: parseTime(run.outputStartTime),
          end: parseTime(run.outputEndTime),
        }
      : undefined
  }

  const shownRun = computed<ShownRun | undefined>(() => {
    const shown = toValue(options.shown)
    if (!shown) return undefined
    if (shown.formerRun) return { isCurrent: false, ...shown.formerRun }
    const { taskRunId, data } = shown
    if (taskRunId === undefined) {
      const timeZero = getRunStart(data)?.getTime()
      const run = currentRunsOfLayer.value.find(
        (run) => parseTime(run.time0)?.getTime() === timeZero,
      )
      return run && describe(run)
    }
    const run = runs.value.get(taskRunId)
    if (run) return { ...describe(run), output: getOutput(run, data) }
    // Not (yet) answered: only T0, which does not change
    const copy = taskRunsStore.getTaskRunById(taskRunId)
    return {
      timeZero: copy ? new Date(copy.timeZeroTimestamp) : getRunStart(data),
    }
  })

  const notice = computed(() => {
    const shown = toValue(options.shown)
    if (!shown) return undefined
    return getRunNotice({
      run: shownRun.value,
      isPicked: shown.taskRunId !== undefined || !!shown.formerRun,
      hasOnlyScenarios: hasOnlyScenarios.value,
      time: shown.time,
    })
  })

  /** Of the runs that were asked for, those that are known not to be current */
  const nonCurrentIds = computed(() =>
    [...runs.value.values()]
      .filter((run) => run.current === false)
      .map(({ id }) => id),
  )

  /** Of the run of the picture, see `ShownRun` */
  const output = computed(() => shownRun.value?.output)

  return { notice, output, nonCurrentIds }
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
