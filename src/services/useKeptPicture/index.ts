import type { Layer } from '@deltares/fews-wms-requests'
import { until } from '@vueuse/core'
import { isEqual } from 'lodash-es'
import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { getTimesFromCapabilities } from '@/lib/capabilities'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import {
  getKeptLayer,
  getKeptName,
  getOwnSettings,
  isSamePicture,
  isWithinOutput,
  type KeptPicture,
  type OutputPeriod,
  type RunOfPicture,
} from '@/lib/map/keptPicture'
import type { TaskRun } from '@/lib/taskruns'
import { getRunStart } from '@/lib/time/dataInfo'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useTaskRunsStore } from '@/stores/taskRuns'

/** Why the kept picture cannot be shown, or `ready` */
export type KeptStatus =
  | 'ready'
  /** The map has the same picture */
  | 'same'
  | 'loading'
  /** Nothing is asked while the time plays */
  | 'waiting'
  | 'failed'

/** So long the map says why the kept picture is gone */
const NOTE_MS = 6000

interface Options {
  layerName: MaybeRefOrGetter<string>
  capabilities: MaybeRefOrGetter<Layer | undefined>
  /** Newer capabilities are on their way */
  isDataRequested: MaybeRefOrGetter<boolean>
  taskRunId: MaybeRefOrGetter<string | undefined>
  /** What the map was asked to draw */
  requested: MaybeRefOrGetter<AnimatedRasterLayerOptions | undefined>
  /** What the map really draws, undefined when that is not clear to see */
  picture: MaybeRefOrGetter<AnimatedRasterLayerOptions | undefined>
  isLayerShown: MaybeRefOrGetter<boolean>
  isStreamline: MaybeRefOrGetter<boolean>
  /** The time plays or is dragged */
  isTimeBusy: MaybeRefOrGetter<boolean>
  /** Nobody can see the map */
  isMapHidden: MaybeRefOrGetter<boolean>
  elevationUnit: MaybeRefOrGetter<string>
  /** The current run that the layer is of, if that is clear */
  fetchRunOfLayer: () => Promise<TaskRun | undefined>
}

function getOutput(run: TaskRun): OutputPeriod | undefined {
  const { outputStartTimestamp: start, outputEndTimestamp: end } = run
  return start && end ? { start, end } : undefined
}

function isSameTime(timeZero: Date | undefined, { run }: KeptPicture) {
  return timeZero?.getTime() === run?.timeZero?.getTime()
}

/**
 * Compares the map, A, with a picture of the same layer that the user keeps, B.
 * B is a second layer in the map, so to flip between them asks nothing.
 */
export function useKeptPicture(options: Options) {
  const { t } = useI18n()
  const taskRunsStore = useTaskRunsStore()
  const workflowsStore = useAvailableWorkflowsStore()

  const kept = shallowRef<KeptPicture>()
  /** What to ask for; a new object asks again */
  const layer = shallowRef<AnimatedRasterLayerOptions>()
  /** What FEWS says of the task run of the kept picture */
  const capabilities = shallowRef<Layer>()

  const drawn = shallowRef<AnimatedRasterLayerOptions>()
  const hasFailed = ref(false)
  const isAsked = ref(false)
  let formerlyDrawn: AnimatedRasterLayerOptions | undefined

  /** The run that the capabilities are of, which follow the choice of a run */
  const runOfData = ref(toValue(options.taskRunId))
  /**
   * The current run is a newer one than that of the kept picture. That one is
   * still there to compare with, but cannot be asked for any more.
   */
  const isOfFormerRun = ref(false)
  /** The picture is on its way, and can be of a newer run */
  const isLoading = ref(false)
  /** FEWS still had the same run after the picture had come */
  let isRunCertain = false
  /** The next answer of FEWS was asked for before the picture had come */
  let isNextAnswerOld = false
  /** The map was refreshed since, and can differ with the same settings */
  const isMapNewer = ref(false)
  /** The map asked for a picture since, which can be of a newer run */
  const isMapAsked = ref(false)

  /** Why FEWS cannot be asked for the kept picture: it could send another */
  const askingEnds = computed(() => {
    if (isOfFormerRun.value) return 'newerRun'
    // Nothing tells of the current run while the map has another one
    const isUnknown = kept.value && kept.value.taskRunId === undefined
    return isUnknown && runOfData.value !== undefined ? 'unknownRun' : undefined
  })

  // The first picture is asked for at once, also while the time plays
  const isResting = computed(
    () =>
      !toValue(options.isMapHidden) &&
      !(toValue(options.isTimeBusy) && isAsked.value),
  )
  const isPaused = computed(() => !isResting.value || !!askingEnds.value)
  const isDrawn = computed(
    () => !!drawn.value && isEqual(drawn.value, layer.value),
  )

  /** Of the task run that the map shows too, as far as FEWS tells */
  const isOfSameRun = computed(() => {
    const picture = kept.value
    const taskRunId = toValue(options.taskRunId)
    if (!picture || isOfFormerRun.value) return false
    if (picture.taskRunId === taskRunId) return true
    const runStart = getRunStart(toValue(options.capabilities))
    return (
      !!picture.output &&
      taskRunId === undefined &&
      isSameTime(runStart, picture)
    )
  })
  /** The picture on the map, with the id of its run when that is the same */
  const compared = computed(() => {
    const current = toValue(options.requested)
    return current && isOfSameRun.value
      ? { ...current, taskRunId: kept.value?.taskRunId }
      : current
  })

  /** The map can be of a rerun, though all settings are the same */
  const canMapDiffer = computed(
    // The picture of a run that is chosen stays the same
    () => isMapNewer.value && toValue(options.taskRunId) === undefined,
  )
  /** As above, but not yet known: only for a picture that stays of its run */
  const canMapBeNewer = computed(
    () =>
      isMapAsked.value &&
      !!kept.value?.output &&
      toValue(options.taskRunId) === undefined,
  )

  /** The user wants to see B. The map never goes there by itself */
  const isWanted = ref(false)
  const status = computed<KeptStatus>(() => {
    const isSame =
      !!kept.value &&
      !isOfFormerRun.value &&
      !canMapDiffer.value &&
      !canMapBeNewer.value &&
      isSamePicture(kept.value, compared.value)
    if (hasFailed.value) return 'failed'
    // B stays on when the map only passes it, as while playing
    if (isSame && !(isWanted.value && isDrawn.value)) return 'same'
    if (isDrawn.value) return 'ready'
    return isResting.value ? 'loading' : 'waiting'
  })

  watch(status, (next) => {
    if (next !== 'ready') isWanted.value = false
  })
  const isShown = computed(
    () =>
      isWanted.value &&
      status.value === 'ready' &&
      toValue(options.isLayerShown),
  )

  const canKeep = computed(
    () =>
      toValue(options.isLayerShown) &&
      !toValue(options.isStreamline) &&
      // Not that of the layer before
      toValue(options.picture)?.name === toValue(options.layerName) &&
      !isShown.value,
  )

  function getRun(id: string | undefined): RunOfPicture | undefined {
    const run = taskRunsStore.getTaskRunById(id)
    return run && describeRun(run)
  }

  function describeRun(run: TaskRun): RunOfPicture {
    const { workflowId, timeZeroTimestamp, dispatchTimestamp } = run
    return {
      workflow: workflowsStore.byId(workflowId)?.name ?? workflowId,
      timeZero: new Date(timeZeroTimestamp),
      dispatched: dispatchTimestamp ? new Date(dispatchTimestamp) : undefined,
    }
  }

  function getCurrentRun(data: Layer | undefined): RunOfPicture | undefined {
    const timeZero = getRunStart(data)
    return timeZero && { workflow: t('keptPicture.runWhenKept'), timeZero }
  }

  function keep() {
    const picture = toValue(options.picture)
    if (!canKeep.value || !picture) return
    clearNote()
    reset()
    const data = toValue(options.capabilities)
    kept.value = {
      ...getOwnSettings(picture),
      layerName: picture.name,
      run: getRun(picture.taskRunId) ?? getCurrentRun(data),
    }
    capabilities.value = data
    if (!picture.taskRunId && getRunStart(data)) void pinRun(kept.value)
  }

  /**
   * Makes the kept picture one of a run with an id, which FEWS can always be
   * asked for. Without an answer it stays one of the current run.
   */
  async function pinRun(picture: KeptPicture) {
    let run: TaskRun | undefined
    try {
      run = await options.fetchRunOfLayer()
    } catch (error) {
      console.error(error)
    }
    if (!run || !isSameTime(new Date(run.timeZeroTimestamp), picture)) return
    // It is asked for once more, which would take it away from the user
    await until(() => isWanted.value || !isResting.value).toBe(false)
    const output = getOutput(run)
    const sum = toValue(options.requested)?.aggregationLabel
    if (kept.value !== picture || !output) return
    if (!isWithinOutput(picture, sum, output)) return
    isOfFormerRun.value = false
    // Also when that was before there was an id
    if (isMapAsked.value) isMapNewer.value = true
    kept.value = {
      ...picture,
      taskRunId: run.taskRunId,
      run: describeRun(run),
      output,
    }
  }

  /**
   * Its own run does not have the whole of a sum. Then it is one of the current
   * run again, but only as long as that is certainly the same one.
   */
  function unpinRun(picture: KeptPicture) {
    const runStart = getRunStart(toValue(options.capabilities))
    if (isMapNewer.value || !isSameTime(runStart, picture)) {
      return dropBecause('sumNotInRun')
    }
    kept.value = { ...picture, taskRunId: undefined, output: undefined }
  }

  function reset() {
    isWanted.value = false
    isAsked.value = false
    hasFailed.value = false
    drawn.value = undefined
    formerlyDrawn = undefined
    layer.value = undefined
    isOfFormerRun.value = false
    isLoading.value = false
    isRunCertain = false
    isNextAnswerOld = false
    isMapNewer.value = false
    isMapAsked.value = false
  }

  function drop() {
    reset()
    kept.value = undefined
    capabilities.value = undefined
  }

  const note = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  function clearNote() {
    clearTimeout(timer)
    note.value = ''
  }
  onScopeDispose(clearNote)

  function dropBecause(
    reason:
      | 'otherLayer'
      | 'streamlines'
      | 'timeGone'
      | 'newerRun'
      | 'unknownRun'
      | 'sumNotInRun',
  ) {
    if (!kept.value) return
    drop()
    clearNote()
    note.value = t(`keptPicture.gone.${reason}`)
    timer = setTimeout(clearNote, NOTE_MS)
  }

  watch(
    () => toValue(options.layerName),
    () => dropBecause('otherLayer'),
    { flush: 'sync' },
  )
  watch(
    () => toValue(options.isStreamline),
    (isStreamline) => {
      if (isStreamline) dropBecause('streamlines')
    },
  )

  // The settings that both have go to the kept picture as well
  watch([kept, () => toValue(options.requested)], ([picture, current]) => {
    if (!picture || current?.name !== picture.layerName) return
    const { output } = picture
    if (output && !isWithinOutput(picture, current.aggregationLabel, output)) {
      return unpinRun(picture)
    }
    const next = getKeptLayer(picture, current)
    if (!isEqual(next, layer.value)) layer.value = next
  })

  // It has to be asked for: the map moved, the layer was off, it failed, or a
  // setting that both have changed
  watch(
    () => !isDrawn.value && !isLoading.value && askingEnds.value,
    (reason) => {
      if (reason) dropBecause(reason)
    },
  )

  // Newer data, for which the map asks its own picture again as well
  watch(
    () => toValue(options.capabilities),
    (data) => {
      runOfData.value = toValue(options.taskRunId)
      if (!kept.value || !data || isOfFormerRun.value) return
      const former = capabilities.value
      // A run does not change by itself, and the map has another one now
      if (runOfData.value !== kept.value.taskRunId) {
        isMapNewer.value = true
        return
      }
      if (!canAskAgain(data)) return
      if (isDrawn.value && !isLoading.value && !isNextAnswerOld) {
        isRunCertain = true
      }
      isNextAnswerOld = false
      const isUnchanged =
        !!getRunStart(data) && getVersion(data) === getVersion(former)
      if (isUnchanged) isMapNewer.value = true
      else askAgain()
    },
  )

  function askAgain() {
    if (layer.value) layer.value = { ...layer.value }
  }

  function getVersion(data: Layer | undefined): string {
    return [data?.firstValueTime, data?.lastValueTime].join()
  }

  /** Whether FEWS still has the kept picture, as far as these tell */
  function canAskAgain(data: Layer): boolean {
    if (!kept.value) return false
    const isSameRun =
      getRunStart(data)?.getTime() ===
      getRunStart(capabilities.value)?.getTime()
    if (kept.value.taskRunId === undefined && !isSameRun) {
      // One that was asked for in the meantime can be of either run
      if (isRunCertain) isOfFormerRun.value = true
      else dropBecause('newerRun')
      return false
    }
    capabilities.value = data
    if (!hasTime(data, kept.value.time)) {
      dropBecause('timeGone')
      return false
    }
    return true
  }

  /** Without it FEWS sends an empty picture */
  function hasTime(data: Layer, time: Date | undefined): boolean {
    const times = getTimesFromCapabilities(data)
    const [first, last] = [times[0], times.at(-1)]
    if (data.completelyMissing || !first || !last) return false
    return !time || (time >= first && time <= last)
  }

  function onDrawn(picture?: AnimatedRasterLayerOptions) {
    if (picture && isLoading.value) {
      isNextAnswerOld = toValue(options.isDataRequested)
    }
    isLoading.value = false
    formerlyDrawn = drawn.value ?? formerlyDrawn
    drawn.value = picture
    if (picture) hasFailed.value = false
  }
  function onRequest(isSame: boolean) {
    isAsked.value = true
    isLoading.value = true
    isRunCertain = false
    // One with an id stays of that run, also when the map gets a rerun
    if (!kept.value?.output) isMapNewer.value = false
    hasFailed.value = false
    // It is still on the map, and is only loaded again to see if it changed
    if (isSame) drawn.value = formerlyDrawn
  }
  /** The map asks for its own picture */
  function onMapRequest() {
    isMapAsked.value = true
  }
  function onFailed() {
    isLoading.value = false
    drawn.value = undefined
    formerlyDrawn = undefined
    hasFailed.value = true
  }

  const ensembles = computed(
    () => toValue(options.capabilities)?.ensembles ?? [],
  )
  function getName(withTime: boolean): string {
    if (!kept.value) return ''
    const current = compared.value
    return getKeptName(
      kept.value,
      current,
      {
        currentRun:
          getRun(toValue(options.taskRunId)) ??
          getCurrentRun(toValue(options.capabilities)),
        isOfFormerRun: isOfFormerRun.value,
        hasMoreEnsembles: ensembles.value.length > 1,
        elevationUnit: toValue(options.elevationUnit),
        withTime,
      },
      t,
    )
  }

  return {
    kept,
    layer,
    capabilities,
    status,
    isPaused,
    isWanted,
    isShown,
    isOfSameRun,
    canMapDiffer,
    canKeep,
    keep,
    drop,
    /** Why it is gone, for a short time */
    note,
    /** Only what differs, for the button */
    name: computed(() => getName(false)),
    /** Always with the time, for the map */
    title: computed(() => getName(true)),
    onDrawn,
    onRequest,
    onMapRequest,
    onFailed,
  }
}
