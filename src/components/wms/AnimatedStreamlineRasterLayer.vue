<template></template>

<script setup lang="ts">
import { type Layer } from '@deltares/fews-wms-requests'
import {
  StreamlineStyle,
  WMSStreamlineLayer,
  type WMSStreamlineLayerOptions,
  TrailParticleShape,
} from '@deltares/webgl-streamline-visualizer'
import { useMap } from '@/services/useMap'
import { onMounted, onUnmounted, toRaw, watch } from 'vue'

import { configManager } from '@/services/application-config'
import { type AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import type { MapLayerMouseEvent, MapLayerTouchEvent } from 'maplibre-gl'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { useLayer } from '@/services/useLayer'
import { absoluteUrl } from '@/lib/utils/absoluteUrl'
import { getVelocityField, type VelocityField } from '@/lib/map/velocity'

type StreamlineLayerOptionsFews = Layer['animatedVectors']

const DEFAULT_STREAMLINE_OPTIONS = {
  defaultNumParticles: 1000,
  defaultParticleSize: 3,
  defaultSpeedFactor: 0.2,
  defaultFadeAmountPerSecond: 0.1,
  defaultSpeedExponent: 1,
  defaultMaxAge: 2,
  defaultGrowthRate: undefined,
  trailParticleOptions: undefined,
}

const DEFAULT_WAVECREST_OPTIONS = {
  defaultNumParticles: 1000,
  defaultParticleSize: 12,
  defaultSpeedFactor: 0.02,
  defaultFadeAmountPerSecond: 3,
  defaultSpeedExponent: 1,
  defaultMaxAge: 10,
  defaultGrowthRate: 1,
  trailParticleOptions: {
    shape: TrailParticleShape.Rectangle,
    aspectRatio: 10,
    doRotate: true,
  },
}

interface Props {
  layerOptions: AnimatedRasterLayerOptions
  streamlineOptions?: StreamlineLayerOptionsFews
  layerId: string
  enableDoubleClick?: boolean
  /**
   * Stops drawing while the map is out of sight, such as behind a panel, or
   * while the lines are not what was asked for
   */
  paused?: boolean
  /** The capabilities say that the layer has levels */
  hasElevation?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  enableDoubleClick: false,
  paused: false,
  hasElevation: false,
})
const isLoading = defineModel<boolean>('isLoading', { default: false })
const emit = defineEmits<{
  doubleclick: [event: MapLayerMouseEvent | MapLayerTouchEvent]
  /**
   * The layer that the map draws now, undefined while it loads. The time is
   * the nearest one that the visualiser has, if that is another one. With the
   * velocities of the lines, when the visualiser has them as expected.
   */
  drawn: [
    layer?: AnimatedRasterLayerOptions,
    time?: Date,
    velocities?: VelocityField,
  ]
  /** The velocities, or what is needed for them, could not be loaded */
  failed: [layer: AnimatedRasterLayerOptions]
}>()

const { map } = useMap()

let layer: WMSStreamlineLayer | null = null
/** The query of the last request for velocities */
let lastRequest: URLSearchParams | undefined
/** That of the velocities on the map */
let drawnRequest: URLSearchParams | undefined
let isLoaded = false
let velocities: VelocityField | undefined
let isUpdating = false

useLayer(props.layerId, setupLayer())

onMounted(() => {
  addHooksToMapObject()
})

onUnmounted(() => {
  clearTimeout(mismatchTimer)
  emit('drawn')
  removeHooksFromMapObject()
})

// A layer that is not drawn asks for no new frames, so the animation stops
// and goes on where it was
function applyPaused() {
  if (!map?.getLayer(props.layerId)) return
  map.setLayoutProperty(
    props.layerId,
    'visibility',
    props.paused ? 'none' : 'visible',
  )
}
watch(() => props.paused, applyPaused)

watch(
  () => props.enableDoubleClick,
  () => {
    removeHooksFromMapObject()
    addHooksToMapObject()
  },
)

function addHooksToMapObject() {
  if (props.enableDoubleClick) {
    map?.on('dblclick', onDoubleClick)
  }
}

function removeHooksFromMapObject(): void {
  map?.off('dblclick', onDoubleClick)
}

// Allow only one simultaneous request to wait for layer initialisation; abort
// all requests but the last.
function isAbortError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'AbortError') return true
  return String(error).toLowerCase().includes('abort')
}

function addUpdateWatcher<T>(
  watchExpression: () => T,
  callback: (newValue: T) => void | Promise<void>,
): void {
  let abortController = new AbortController()
  watch(watchExpression, async (newValue) => {
    if (!layer) return

    abortController.abort('Cancelled by new request')
    abortController = new AbortController()

    const isInitialised = await layer.waitForInitialisation(
      abortController.signal,
    )
    if (!isInitialised) return

    try {
      await callback(newValue)
    } catch (error) {
      // Requests are aborted when a newer update supersedes them.
      if (isAbortError(error)) return
      onFailed('Failed to update the streamline layer:', error)
    }
  })
}

// Update the velocity field when the time, elevation, ensemble selection or
// color scale range is changed, abort all but the last change.
addUpdateWatcher(
  () => props.layerOptions.time,
  async (time) => {
    if (!layer || !time) return
    await layer.setTime(time)
  },
)
addUpdateWatcher(
  () => props.layerOptions.elevation,
  (elevation) => {
    if (!layer || !usesElevation()) return
    return layer.setElevation(elevation ?? null)
  },
)
addUpdateWatcher(
  () => props.layerOptions.ensembleSelection,
  (ensembleSelection) => {
    if (!layer) return
    return layer.setEnsembleSelection(ensembleSelection ?? null)
  },
)
addUpdateWatcher(
  () => props.layerOptions.colorScaleRange,
  (colorScaleRange) => {
    if (!layer) return
    return layer.setColorScaleRange(
      getColorScaleRangeFromString(colorScaleRange) ?? null,
    )
  },
)
addUpdateWatcher(
  () => props.layerOptions.useDisplayUnits,
  (useDisplayUnits) => {
    if (!layer) return
    layer.setDisplayUnits(useDisplayUnits)
  },
)
addUpdateWatcher(
  () => props.layerOptions.style,
  (style) => {
    if (!layer || !style) return
    layer.setStyle(style)
  },
)
addUpdateWatcher(
  () => props.layerOptions.useLastValue,
  (useLastValue) => {
    if (!layer) return
    return layer.setUseLastValue(useLastValue ?? false)
  },
)

/**
 * A layer without levels also gets the one that a dashboard group shares, which
 * the visualiser refuses. With levels but without the bounds of the visualiser,
 * which needs both, another level fails visibly.
 */
function usesElevation(): boolean {
  return props.hasElevation || !!layer?.['elevationBounds']
}

function onFailed(message: string, error: unknown) {
  console.error(message, error)
  isLoading.value = false
  emit('failed', toRaw(props.layerOptions))
}

/**
 * Whether the velocities are of these choices. A choice is not in them when it
 * was made while the layer started up, or while the map moved: the visualiser
 * then asks for it later.
 */
function isOfRequest(
  options: AnimatedRasterLayerOptions,
  query: URLSearchParams,
): boolean {
  const ask = (name: string) => query.get(name) ?? undefined
  const elevation = ask('elevation')
  const { ensembleSelection } = options
  return (
    ask('useDisplayUnits') === options.useDisplayUnits?.toString() &&
    ask('ensembleId') === ensembleSelection?.ensembleId &&
    ask('ensembleMemberId') === ensembleSelection?.ensembleMemberId &&
    // Without levels, the elevation says nothing about the velocities
    (!usesElevation() ||
      (elevation === undefined ? undefined : Number(elevation)) ===
        (options.elevation ?? undefined)) &&
    ask('taskRunId') === options.taskRunId
  )
}

/** Says that the map draws what was asked for, when no request is under way */
function reportDrawn() {
  if (!isUpdating && isLoaded) emitDrawn(toRaw(props.layerOptions))
}

function emitDrawn(options: AnimatedRasterLayerOptions) {
  if (!drawnRequest || !isOfRequest(options, drawnRequest)) return
  emit('drawn', options, getTime(drawnRequest), velocities)
}

/** Longer than a choice takes to reach the visualiser, which checks every 50 ms */
const CHOICE_MS = 250
let mismatchTimer: ReturnType<typeof setTimeout> | undefined

/**
 * Velocities of other choices than the map has, without a request to come,
 * would leave the map loading for ever.
 */
function reportMismatch() {
  clearTimeout(mismatchTimer)
  mismatchTimer = setTimeout(() => {
    // The visualiser asks again after these
    if (isUpdating || map?.isMoving() || !isLoaded || !drawnRequest) return
    const options = toRaw(props.layerOptions)
    if (!isOfRequest(options, drawnRequest)) emit('failed', options)
  }, CHOICE_MS)
}

function getTime(query: URLSearchParams): Date | undefined {
  const time = Date.parse(query.get('time') ?? '')
  return Number.isNaN(time) ? undefined : new Date(time)
}

/**
 * Only after a request that was answered: after one that failed, or none at
 * all, the former velocities stay, of the former request.
 */
function keepVelocities(layer: WMSStreamlineLayer, former?: URLSearchParams) {
  if (lastRequest === former || !lastRequest) return
  drawnRequest = lastRequest
  velocities = getVelocityField(layer, getTime(drawnRequest)?.getTime())
}

// Not all options need other velocities, such as the range of the colours
watch(
  () => props.layerOptions,
  async () => {
    if (!(await layer?.waitForInitialisation())) return
    await afterOtherUpdates()
    reportDrawn()
  },
)

/** The options are given to the visualiser one by one */
function afterOtherUpdates() {
  return new Promise((resolve) => setTimeout(resolve))
}

/**
 * Adds what the visualiser does not ask for: the task run, and elevation 0,
 * which it leaves out so that FEWS would choose one.
 */
function completeRequest(request: Request, taskRunId?: string): Request {
  const url = new URL(request.url)
  const query = url.searchParams
  const wms = query.get('request')
  if (taskRunId && (wms === 'GetMap' || wms === 'GetCapabilities')) {
    query.set('taskRunId', taskRunId)
  }
  if (wms !== 'GetMap') return new Request(url, request)
  if (!query.has('elevation') && layer?.['elevation'] === 0) {
    query.set('elevation', '0')
  }
  lastRequest = query
  return new Request(url, request)
}

function setupLayer(): WMSStreamlineLayer {
  const transformRequest = createTransformRequestFn()
  // Another task run makes a new layer
  const { taskRunId } = props.layerOptions
  const options: WMSStreamlineLayerOptions = {
    ...mergeOptions(props.layerOptions, props.streamlineOptions),
    transformRequest: (request: Request) =>
      transformRequest(completeRequest(request, taskRunId)),
    downsampleFactorWMS: 2,
  }

  // Create and initialise new streamline layer.
  layer = new WMSStreamlineLayer(props.layerId, options)
  layer.on('start-loading', () => {
    isLoading.value = true
    emit('drawn')
  })
  updateOneByOne(layer)

  // Make sure we are at the appropriate time, elevation and color scale range
  // after the visualiser has been added to the map.
  layer.once('add', async () => {
    applyPaused()
    if (!layer || !props.layerOptions) return
    try {
      await layer.initialise(
        props.layerOptions.time,
        props.layerOptions.elevation ?? undefined,
        props.layerOptions.ensembleSelection ?? undefined,
        getColorScaleRangeFromString(props.layerOptions.colorScaleRange),
      )
    } catch (error) {
      // Aborted when the layer is removed
      if (isAbortError(error)) return
      onFailed('Failed to initialise the streamline layer:', error)
    }
  })

  return layer
}

/**
 * How long a request for velocities may take when there is a newer choice. The
 * next one gets twice as long, so that a slow server gets to answer as well.
 */
const PATIENCE_MS = 2000
const TIME_LIMIT_MS = 60_000

/**
 * Asks once for velocities, and returns whether they have come. The visualiser
 * only logs that a request failed, and then has no area to draw. It keeps the
 * former lines here, which are still those of the former choice.
 */
async function updateOnce(
  layer: WMSStreamlineLayer,
  update: () => Promise<void>,
  controller: AbortController,
): Promise<boolean> {
  const ofLayer: AbortController = layer['abortController']
  const abort = () => controller.abort()
  ofLayer.signal.addEventListener('abort', abort)
  const timer = setTimeout(abort, TIME_LIMIT_MS)
  const formerArea = layer['boundingBoxWMS']
  try {
    // The visualiser reads the signal at once, for this request only
    Object.assign(layer, { abortController: controller })
    const result = update()
    Object.assign(layer, { abortController: ofLayer })
    await result
  } finally {
    clearTimeout(timer)
    ofLayer.signal.removeEventListener('abort', abort)
  }
  if (layer['boundingBoxWMS'] !== null) return true
  if (formerArea && !ofLayer.signal.aborted) {
    layer['boundingBoxWMS'] = formerArea
    layer.visualiser?.start()
  }
  return false
}

/**
 * The visualiser draws the answers in the order in which they arrive, so an
 * earlier time could replace a later one. With one request at a time the last
 * answer is always the last choice. A slow request makes way for a newer one.
 */
function updateOneByOne(layer: WMSStreamlineLayer) {
  const update = layer['updateVelocityField'].bind(layer)
  let isOutdated = false
  let needsReset = false
  let startedAt = 0
  let running: AbortController | undefined
  let patience = PATIENCE_MS
  let impatience: ReturnType<typeof setTimeout> | undefined
  layer['updateVelocityField'] = async (doReset: boolean) => {
    // This request comes first, also when the map moves and it is skipped
    clearTimeout(mismatchTimer)
    isOutdated = true
    needsReset ||= doReset
    // Also during the first request, so that another choice does not wait for it
    layer['isInitialised'] = true
    if (isUpdating) {
      clearTimeout(impatience)
      // oxlint-disable-next-line weboc/no-computer-clock -- timer
      const wait = startedAt + patience - Date.now()
      impatience = setTimeout(
        () => {
          patience *= 2
          running?.abort()
        },
        Math.max(wait, 0),
      )
      return
    }
    isUpdating = true
    try {
      while (isOutdated) {
        await afterOtherUpdates()
        // Removed in the meantime
        if (layer['abortController'].signal.aborted) return
        const reset = needsReset
        isOutdated = needsReset = false
        clearTimeout(impatience)
        // oxlint-disable-next-line weboc/no-computer-clock -- timer
        startedAt = Date.now()
        running = new AbortController()
        const asked = toRaw(props.layerOptions)
        const former = lastRequest
        isLoaded = await updateOnce(layer, () => update(reset), running)
        if (!isLoaded) continue
        keepVelocities(layer, former)
        patience = PATIENCE_MS
        // On the map until the answer to the newer choice comes
        if (isOutdated) emitDrawn(asked)
      }
    } finally {
      clearTimeout(impatience)
      isUpdating = false
    }
    // Moving again: the visualiser asks for the new area afterwards
    if (map?.isMoving()) return
    isLoading.value = false
    if (!isLoaded) return emit('failed', toRaw(props.layerOptions))
    reportDrawn()
    reportMismatch()
  }
}

function onDoubleClick(event: MapLayerMouseEvent | MapLayerTouchEvent) {
  emit('doubleclick', event)
}

function mergeOptions(
  layerOptions: AnimatedRasterLayerOptions,
  streamlineOptions: StreamlineLayerOptionsFews,
): WMSStreamlineLayerOptions {
  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const baseUrlWms = absoluteUrl(`${baseUrl}/wms`)

  const isWaveCrest = streamlineOptions?.particleType === 'wave-crest'

  const {
    defaultNumParticles,
    defaultParticleSize,
    defaultSpeedFactor,
    defaultFadeAmountPerSecond,
    defaultSpeedExponent,
    defaultMaxAge,
    defaultGrowthRate,
    trailParticleOptions,
  } = isWaveCrest ? DEFAULT_WAVECREST_OPTIONS : DEFAULT_STREAMLINE_OPTIONS

  return {
    baseUrl: baseUrlWms.toString(),
    layer: layerOptions.name,
    style: layerOptions.style,
    useDisplayUnits: layerOptions.useDisplayUnits,
    streamlineStyle: streamlineOptions?.coloredParticles
      ? StreamlineStyle.MagnitudeColoredParticles
      : StreamlineStyle.ColoredParticles,
    numParticles: streamlineOptions?.numberOfParticles ?? defaultNumParticles,
    particleSize: streamlineOptions?.particleSize ?? defaultParticleSize,
    speedFactor: streamlineOptions?.speedFactor ?? defaultSpeedFactor,
    fadeAmountPerSecond:
      streamlineOptions?.fadeAmount ?? defaultFadeAmountPerSecond,
    speedExponent: streamlineOptions?.speedExponent ?? defaultSpeedExponent,
    particleColor: streamlineOptions?.particleColor
      ? `#${streamlineOptions?.particleColor}`
      : undefined,
    maxAge: streamlineOptions?.maximumParticleAge ?? defaultMaxAge,
    growthRate: defaultGrowthRate,
    trailParticleOptions,
  }
}

function getColorScaleRangeFromString(
  colorScaleRangeString?: string,
): [number, number] | undefined {
  if (!colorScaleRangeString) return undefined
  return colorScaleRangeString.split(',', 2).map(Number.parseFloat) as [
    number,
    number,
  ]
}
</script>
