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
  type KeptPicture,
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
  /** What FEWS says of the current run now, while the map has another one */
  fetchCurrentRun: () => Promise<Layer | undefined>
  /** The current run that the layer is of, if that is clear */
  fetchRunOfLayer: () => Promise<TaskRun | undefined>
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
  let isLoading = false
  /** FEWS still had the same run after the picture had come */
  let isRunCertain = false
  /** The next answer of FEWS was asked for before the picture had come */
  let isNextAnswerOld = false
  /** The map was refreshed since, and can differ with the same settings */
  const isMapNewer = ref(false)

  // Nothing else tells of the current run while the map has another one
  const needsCheck = computed(
    () =>
      !!kept.value &&
      kept.value.taskRunId === undefined &&
      runOfData.value !== undefined,
  )
  const isChecked = ref(false)
  /** The layer has to ask, and waits for that */
  const isBlocked = ref(false)

  // The first picture is asked for at once, also while the time plays
  const isResting = computed(
    () =>
      !toValue(options.isMapHidden) &&
      !(toValue(options.isTimeBusy) && isAsked.value),
  )
  const isPaused = computed(
    () =>
      !isResting.value ||
      isOfFormerRun.value ||
      (needsCheck.value && !isChecked.value),
  )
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
      !!picture.wasCurrent &&
      taskRunId === undefined &&
      picture.run?.timeZero?.getTime() === runStart?.getTime()
    )
  })
  /** The picture on the map, with the id of its run when that is the same */
  const compared = computed(() => {
    const current = toValue(options.requested)
    return current && isOfSameRun.value
      ? { ...current, taskRunId: kept.value?.taskRunId }
      : current
  })

  /** The user wants to see B. The map never goes there by itself */
  const isWanted = ref(false)
  const status = computed<KeptStatus>(() => {
    const isSame =
      !!kept.value &&
      !isOfFormerRun.value &&
      // The picture of a run that is chosen stays the same
      !(isMapNewer.value && toValue(options.taskRunId) === undefined) &&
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
    if (!run || !isRunOf(picture, run)) return
    // It is asked for once more, which would take it away from the user
    await until(isWanted).toBe(false)
    if (kept.value !== picture) return
    isOfFormerRun.value = false
    kept.value = {
      ...picture,
      taskRunId: run.taskRunId,
      run: describeRun(run),
      wasCurrent: true,
    }
  }

  function isRunOf({ time, run: known }: KeptPicture, run: TaskRun): boolean {
    const { timeZeroTimestamp, outputStartTimestamp, outputEndTimestamp } = run
    return (
      timeZeroTimestamp === known?.timeZero?.getTime() &&
      // A layer can start with the end of older runs
      !!time &&
      !!outputStartTimestamp &&
      !!outputEndTimestamp &&
      time.getTime() >= outputStartTimestamp &&
      time.getTime() <= outputEndTimestamp
    )
  }

  function reset() {
    isWanted.value = false
    isAsked.value = false
    hasFailed.value = false
    drawn.value = undefined
    formerlyDrawn = undefined
    layer.value = undefined
    isOfFormerRun.value = false
    isLoading = false
    isRunCertain = false
    isNextAnswerOld = false
    isMapNewer.value = false
    isChecked.value = false
    isBlocked.value = false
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
    reason: 'otherLayer' | 'streamlines' | 'timeGone' | 'newerRun',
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
    const next = getKeptLayer(picture, current)
    if (isEqual(next, layer.value)) return
    if (isOfFormerRun.value) dropBecause('newerRun')
    else layer.value = next
  })

  // Newer data, for which the map asks its own picture again as well
  watch(
    () => toValue(options.capabilities),
    (data) => {
      const isOtherRun = runOfData.value !== toValue(options.taskRunId)
      runOfData.value = toValue(options.taskRunId)
      if (!kept.value || !data || isOfFormerRun.value) return
      const former = capabilities.value
      // A run does not change by itself, and the map has another one now
      if (runOfData.value !== kept.value.taskRunId) {
        isMapNewer.value = true
        if (!isOtherRun && !getRunStart(former)) askAgain()
        return
      }
      if (!canAskAgain(data)) return
      if (isDrawn.value && !isLoading && !isNextAnswerOld) isRunCertain = true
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
      if (isDrawn.value && !isLoading && isRunCertain) {
        isOfFormerRun.value = true
      } else {
        dropBecause('newerRun')
      }
      return false
    }
    capabilities.value = data
    if (!hasTime(data, kept.value.time)) {
      dropBecause('timeGone')
      return false
    }
    return true
  }

  watch(
    () => isBlocked.value && isResting.value && needsCheck.value,
    (isDue) => {
      if (isDue) void checkCurrentRun()
      else isChecked.value = false
    },
  )
  /** What the check that is on its way is for */
  let checking: KeptPicture | undefined
  async function checkCurrentRun() {
    const picture = kept.value
    if (checking === picture) return
    checking = picture
    let data: Layer | undefined
    try {
      data = await options.fetchCurrentRun()
    } catch (error) {
      console.error(error)
    }
    if (checking === picture) checking = undefined
    // Another one is kept, or the map has the current run again
    if (picture !== kept.value || !needsCheck.value) return
    // It is looked up again after the pause
    if (!isResting.value) return
    if (!data) {
      isBlocked.value = false
      onFailed()
    } else if (canAskAgain(data)) {
      isChecked.value = true
    }
  }

  /** Without it FEWS sends an empty picture */
  function hasTime(data: Layer, time: Date | undefined): boolean {
    const times = getTimesFromCapabilities(data)
    const [first, last] = [times[0], times.at(-1)]
    if (data.completelyMissing || !first || !last) return false
    return !time || (time >= first && time <= last)
  }

  function onDrawn(picture?: AnimatedRasterLayerOptions) {
    // The map moves, or the layer is off: it would have to be asked again
    if (!picture && isOfFormerRun.value) return dropBecause('newerRun')
    if (picture && isLoading) {
      isNextAnswerOld = toValue(options.isDataRequested)
    }
    isLoading = false
    formerlyDrawn = drawn.value ?? formerlyDrawn
    drawn.value = picture
    if (picture) hasFailed.value = false
  }
  function onRequest(isSame: boolean) {
    isAsked.value = true
    isLoading = true
    isRunCertain = false
    // One with an id stays of that run, also when the map gets a rerun
    if (!kept.value?.wasCurrent) isMapNewer.value = false
    isBlocked.value = false
    isChecked.value = false
    hasFailed.value = false
    // It is still on the map, and is only loaded again to see if it changed
    if (isSame) drawn.value = formerlyDrawn
  }
  function onBlocked() {
    isBlocked.value = true
    hasFailed.value = false
  }
  function onFailed() {
    isLoading = false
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
    onBlocked,
    onFailed,
  }
}
