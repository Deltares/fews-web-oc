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
  /** Stops drawing while the map is out of sight, such as behind a panel */
  paused?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  enableDoubleClick: false,
  paused: false,
})
const isLoading = defineModel<boolean>('isLoading', { default: false })
const emit = defineEmits<{
  doubleclick: [event: MapLayerMouseEvent | MapLayerTouchEvent]
  /**
   * The layer that the map draws now, undefined while it loads. Results of the
   * visualiser come in any order, so this only holds for a component that is
   * made anew for other layer options.
   */
  drawn: [layer?: AnimatedRasterLayerOptions]
  /** The velocities, or what is needed for them, could not be loaded */
  failed: []
}>()

const { map } = useMap()

let layer: WMSStreamlineLayer | null = null

useLayer(props.layerId, setupLayer())

onMounted(() => {
  addHooksToMapObject()
})

onUnmounted(() => {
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
    if (!layer) return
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

function onFailed(message: string, error: unknown) {
  console.error(message, error)
  isLoading.value = false
  emit('failed')
}

function setupLayer(): WMSStreamlineLayer {
  const transformRequest = createTransformRequestFn()
  // The visualiser takes the nearest time that it knows, maybe another one
  let loadedTime: string | null = null
  const options: WMSStreamlineLayerOptions = {
    ...mergeOptions(props.layerOptions, props.streamlineOptions),
    transformRequest: (request: Request) => {
      const query = new URL(request.url).searchParams
      if (query.get('request') === 'GetMap') loadedTime = query.get('time')
      return transformRequest(request)
    },
    downsampleFactorWMS: 2,
  }

  // Create and initialise new streamline layer.
  layer = new WMSStreamlineLayer(props.layerId, options)
  layer.on('start-loading', () => {
    isLoading.value = true
    emit('drawn')
  })
  layer.on('end-loading', () => {
    isLoading.value = false
    const isRequestedTime =
      loadedTime !== null &&
      Date.parse(loadedTime) === props.layerOptions.time?.getTime()
    if (isRequestedTime) emit('drawn', toRaw(props.layerOptions))
    else emit('failed')
  })
  reportFailedVelocities(layer)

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
 * The visualiser only logs that a request for velocities failed, also after the
 * map moved. It has no event for it, so this looks whether it has an area to
 * draw after each request.
 */
function reportFailedVelocities(layer: WMSStreamlineLayer) {
  const update = layer['updateVelocityField'].bind(layer)
  layer['updateVelocityField'] = async (doReset: boolean) => {
    await update(doReset)
    if (layer['boundingBoxWMS'] === null && !map?.isMoving()) {
      isLoading.value = false
      emit('failed')
    }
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
