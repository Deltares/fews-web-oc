import type { Layer } from '@deltares/fews-wms-requests'
import {
  computed,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import type { MissingRun } from '@/lib/runs/missingRun'
import { useTaskRunsStore } from '@/stores/taskRuns'

/** The capabilities as FEWS answered them, with what was asked */
export interface LayerAnswer {
  layerName: string
  taskRunId?: string
  layer?: Layer
}

const toKey = (taskRunId: string, layerName: string) =>
  JSON.stringify([taskRunId, layerName])

/** An answer about a layer, but without anything to draw */
const isEmpty = ({ layer }: LayerAnswer) =>
  !!layer &&
  (layer.completelyMissing === true ||
    !(layer.times?.length || layer.firstValueTime))

/**
 * The run that a map really shows: the chosen one, or the current run where
 * the chosen one has no picture. The choice stays, for a layer or a node that
 * the run does have a picture for.
 */
export function useRunOfMap(
  chosenId: MaybeRefOrGetter<string | undefined>,
  layerName: MaybeRefOrGetter<string>,
) {
  const store = useTaskRunsStore()
  /** Only known from an answer without times, see `noteAnswer` */
  const emptyKeys = shallowRef<ReadonlySet<string>>(new Set())
  // A new choice is asked for again
  watch(
    () => toValue(chosenId),
    () => {
      if (emptyKeys.value.size > 0) emptyKeys.value = new Set()
    },
    { flush: 'sync' },
  )

  const missingRun = computed<MissingRun | undefined>(() => {
    const taskRunId = toValue(chosenId)
    if (taskRunId === undefined) return undefined
    const unknown = store.getUnknownPick(taskRunId)
    if (unknown) {
      const { state } = unknown
      return { reason: state === 'retrying' ? 'failed' : state }
    }
    const layer = toValue(layerName)
    const run = store.getTaskRunById(taskRunId)
    const isMade = !run?.layerIds || run.layerIds.includes(layer)
    if (!layer || (isMade && !emptyKeys.value.has(toKey(taskRunId, layer))))
      return undefined
    return { reason: 'noPicture', run }
  })

  const shownId = computed(() =>
    missingRun.value ? undefined : toValue(chosenId),
  )

  /** Where FEWS does not tell which layers a run made, its answer does */
  function noteAnswer(answer: LayerAnswer) {
    const { taskRunId, layerName } = answer
    if (taskRunId === undefined || !isEmpty(answer)) return
    emptyKeys.value = new Set([...emptyKeys.value, toKey(taskRunId, layerName)])
  }

  return { missingRun, shownId, noteAnswer }
}
