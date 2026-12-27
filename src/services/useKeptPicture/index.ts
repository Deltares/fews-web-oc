import type { Layer } from '@deltares/fews-wms-requests'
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
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import {
  getKeptLayer,
  getKeptName,
  getOwnSettings,
  isSamePicture,
  type KeptPicture,
  type RunOfPicture,
} from '@/lib/map/keptPicture'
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
  times: MaybeRefOrGetter<Date[] | undefined>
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

  // The first picture is asked for at once, also while the time plays
  const isPaused = computed(
    () =>
      toValue(options.isMapHidden) ||
      (toValue(options.isTimeBusy) && isAsked.value),
  )
  const isDrawn = computed(
    () => !!drawn.value && isEqual(drawn.value, layer.value),
  )

  const status = computed<KeptStatus>(() => {
    const isSame =
      !!kept.value && isSamePicture(kept.value, toValue(options.requested))
    if (hasFailed.value) return 'failed'
    if (isSame) return 'same'
    if (isDrawn.value) return 'ready'
    return isPaused.value ? 'waiting' : 'loading'
  })

  /** The user wants to see B. The map never goes there by itself */
  const isWanted = ref(false)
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
    if (!run) return undefined
    const { workflowId, timeZeroTimestamp, dispatchTimestamp } = run
    return {
      workflow: workflowsStore.byId(workflowId)?.name ?? workflowId,
      timeZero: new Date(timeZeroTimestamp),
      dispatched: dispatchTimestamp ? new Date(dispatchTimestamp) : undefined,
    }
  }

  function keep() {
    const picture = toValue(options.picture)
    if (!canKeep.value || !picture) return
    clearNote()
    reset()
    kept.value = {
      ...getOwnSettings(picture),
      layerName: picture.name,
      run: getRun(picture.taskRunId),
    }
    capabilities.value = toValue(options.capabilities)
  }

  function reset() {
    isWanted.value = false
    isAsked.value = false
    hasFailed.value = false
    drawn.value = undefined
    formerlyDrawn = undefined
    layer.value = undefined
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

  function dropBecause(reason: 'otherLayer' | 'streamlines' | 'timeGone') {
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
    if (!isEqual(next, layer.value)) layer.value = next
  })

  // Newer data, for which the map asks its own picture again as well
  let runOfData = toValue(options.taskRunId)
  watch(
    () => toValue(options.capabilities),
    (data) => {
      const taskRunId = toValue(options.taskRunId)
      const isOtherRun = taskRunId !== runOfData
      runOfData = taskRunId
      if (!kept.value || !data) return
      if (taskRunId === kept.value.taskRunId) {
        capabilities.value = data
        if (!hasTime(data, kept.value.time)) return dropBecause('timeGone')
      }
      if (!isOtherRun && layer.value) layer.value = { ...layer.value }
    },
  )

  /** Without it FEWS sends an empty picture */
  function hasTime(data: Layer, time: Date | undefined): boolean {
    const times = toValue(options.times)
    const [first, last] = [times?.[0], times?.at(-1)]
    if (data.completelyMissing || !first || !last) return false
    return !time || (time >= first && time <= last)
  }

  function onDrawn(picture?: AnimatedRasterLayerOptions) {
    formerlyDrawn = drawn.value ?? formerlyDrawn
    drawn.value = picture
    if (picture) hasFailed.value = false
  }
  function onRequest(isSame: boolean) {
    isAsked.value = true
    hasFailed.value = false
    // It is still on the map, and is only loaded again to see if it changed
    if (isSame) drawn.value = formerlyDrawn
  }
  function onFailed() {
    drawn.value = undefined
    formerlyDrawn = undefined
    hasFailed.value = true
  }

  const ensembles = computed(
    () => toValue(options.capabilities)?.ensembles ?? [],
  )
  function getName(withTime: boolean): string {
    if (!kept.value) return ''
    const current = toValue(options.requested)
    return getKeptName(
      kept.value,
      current,
      {
        currentRun: getRun(current?.taskRunId),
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
    /** Of the task run that the map shows too */
    isOfSameRun: computed(
      () => kept.value?.taskRunId === toValue(options.taskRunId),
    ),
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
    onFailed,
  }
}
