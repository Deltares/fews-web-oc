import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { Ensemble, Layer } from '@deltares/fews-wms-requests'
import { isEqual } from 'lodash-es'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import type {
  ScreenshotBlocker,
  ScreenshotContext,
  ScreenshotState,
} from '@/lib/dynamic-report/screenshotDialog'
import type { ColourScale } from '@/stores/colourScales'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useTaskRunsStore } from '@/stores/taskRuns'

type LayerOptions = MaybeRefOrGetter<AnimatedRasterLayerOptions | undefined>

interface ScreenshotStateOptions {
  layerName: MaybeRefOrGetter<string>
  capabilities: MaybeRefOrGetter<Layer | undefined>
  times: MaybeRefOrGetter<Date[] | undefined>
  isLayerShown: MaybeRefOrGetter<boolean>
  /** What the map was asked to draw */
  requested: LayerOptions
  /** What the user chose, which is requested after a short delay */
  chosen: LayerOptions
  /** What the map draws; undefined while it loads */
  drawn: LayerOptions
  /** Streamlines take the nearest time that they have */
  drawnTime?: MaybeRefOrGetter<Date | undefined>
  hasDrawFailed: MaybeRefOrGetter<boolean>
  /** A streamline layer ignores the aggregation and the task run */
  isStreamline: MaybeRefOrGetter<boolean>
  colourScale: MaybeRefOrGetter<ColourScale | undefined>
  /** The names of the threshold levels in the legend are not there yet */
  areLevelsLoading: MaybeRefOrGetter<boolean>
  ensembles: MaybeRefOrGetter<Ensemble[]>
}

/**
 * What a picture of the map shows, and why it cannot be taken now: only when
 * the map draws what the user chose, with the legend that belongs to it.
 */
export function useScreenshotState(options: ScreenshotStateOptions) {
  const taskRunsStore = useTaskRunsStore()
  const workflowsStore = useAvailableWorkflowsStore()

  // The capabilities arrive some time after the name of the layer
  const hasCapabilities = ref(toValue(options.capabilities) !== undefined)
  watch(
    () => toValue(options.layerName),
    () => (hasCapabilities.value = false),
    { flush: 'sync' },
  )
  watch(
    () => toValue(options.capabilities),
    (capabilities) => (hasCapabilities.value = capabilities !== undefined),
    { flush: 'sync' },
  )

  const drawBlocker = computed<ScreenshotBlocker | undefined>(() => {
    const requested = toValue(options.requested)
    const scale = toValue(options.colourScale)
    if (!isEqual(requested, toValue(options.chosen))) return 'loading'
    if (toValue(options.hasDrawFailed)) return 'failed'
    if (!isEqual(requested, toValue(options.drawn))) return 'loading'
    if (scale?.legendRange !== scale?.requestRange) {
      return scale?.hasLegendFailed ? 'legendFailed' : 'loading'
    }
    return toValue(options.areLevelsLoading) ? 'loading' : undefined
  })

  function getTaskRun(id: string | undefined) {
    if (!id) return undefined
    const run = taskRunsStore.getTaskRunById(id)
    return {
      name: (run && workflowsStore.byId(run.workflowId)?.name) ?? id,
      timeZero: run?.timeZeroTimestamp,
    }
  }

  function getEnsembleMember(layer: AnimatedRasterLayerOptions) {
    const { ensembleId, ensembleMemberId } = layer.ensembleSelection ?? {}
    const ensembles = toValue(options.ensembles).filter(
      (ensemble) => ensemble.ensembleMemberIds.length > 0,
    )
    const isDefault =
      ensembleId === ensembles[0]?.ensembleId &&
      ensembleMemberId === ensembles[0]?.ensembleMemberIds[0]
    if (!ensembleMemberId || isDefault) return undefined
    return ensembles.length > 1
      ? `${ensembleId} ${ensembleMemberId}`
      : ensembleMemberId
  }

  function getAggregation(layer: AnimatedRasterLayerOptions, meta: Layer) {
    const byDefault = meta.aggregation?.[0]?.labels?.[0]
    if (layer.aggregationLabel === byDefault) return undefined
    // Null when the user switched the aggregation off
    return layer.aggregationLabel ?? null
  }

  function getContext(
    layer: AnimatedRasterLayerOptions,
    meta: Layer,
  ): ScreenshotContext | undefined {
    if (!layer.time) return undefined
    const isStreamline = toValue(options.isStreamline)
    return {
      source: layer.name,
      layerTitle: meta.title,
      groupTitle: meta.groupTitle,
      moduleInstanceId: meta.keywordList?.[0]?.moduleInstanceId,
      elevation:
        meta.elevation && typeof layer.elevation === 'number'
          ? {
              value: layer.elevation,
              unit: meta.elevation.unitSymbol,
              isDepth: /depth/i.test(meta.elevation.units ?? ''),
            }
          : undefined,
      aggregation: isStreamline ? undefined : getAggregation(layer, meta),
      ensembleMember: getEnsembleMember(layer),
      taskRun: isStreamline ? undefined : getTaskRun(layer.taskRunId),
      validTime: (toValue(options.drawnTime) ?? layer.time).toISOString(),
    }
  }

  return computed<ScreenshotState>(() => {
    const capabilities = toValue(options.capabilities)
    const layer = toValue(options.requested)
    if (!hasCapabilities.value || !capabilities) return { blocker: 'loading' }
    if (!toValue(options.times)?.length) return { blocker: 'noTimes' }
    if (!toValue(options.isLayerShown)) return { blocker: 'hidden' }
    // Requested just before the capabilities of this layer arrived
    if (layer?.name !== toValue(options.layerName)) {
      return { blocker: 'loading' }
    }
    const context = getContext(layer, capabilities)
    return { context, blocker: drawBlocker.value }
  })
}
