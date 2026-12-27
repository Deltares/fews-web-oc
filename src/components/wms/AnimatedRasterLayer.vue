<template></template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, toRaw, watch } from 'vue'
import { toMercator } from '@turf/projection'
import {
  Coordinates,
  type ErrorEvent as MapLibreErrorEvent,
  type ImageSource,
  ImageSourceSpecification,
  LngLat,
  LngLatBounds,
  MapLayerMouseEvent,
  MapLayerTouchEvent,
  MapStyleDataEvent,
  type MapSourceDataEvent,
} from 'maplibre-gl'
import { configManager } from '@/services/application-config'
import { useMap } from '@/services/useMap'
import { point } from '@turf/helpers'
import { debounce } from 'lodash-es'
import { useLayer, useSource } from '@/services/useLayer'
import { type GetMapFilter, WMSProvider } from '@deltares/fews-wms-requests'
import { getFilterFromLayerOptions } from '@/lib/map'
import { EnsembleSelection } from '@/lib/ensemble'

export interface AnimatedRasterLayerOptions {
  name: string
  time?: Date
  aggregationLabel?: string
  useDisplayUnits?: boolean
  bbox?: LngLatBounds
  elevation?: number | null
  colorScaleRange?: string
  style?: string
  useLastValue?: boolean
  layerType?: string
  taskRunId?: string
  ensembleSelection?: EnsembleSelection
}

interface Props {
  layer: AnimatedRasterLayerOptions
  layerId: string
  opacity?: number
  sourceId: string
  enableDoubleClick?: boolean
  /** Asks for nothing now, and afterwards for what it is behind with */
  paused?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  enableDoubleClick: false,
  opacity: 1,
})
const isLoading = defineModel<boolean>('isLoading', { default: false })

const emit = defineEmits<{
  doubleclick: [event: MapLayerMouseEvent | MapLayerTouchEvent]
  /** The layer that the map draws now, undefined while it loads another */
  drawn: [layer?: AnimatedRasterLayerOptions]
  /** A picture is asked for: whether it is the one that the map draws now */
  request: [isSame: boolean]
  /** It has to ask for a picture, and does not while it is paused */
  blocked: []
  /** The image of the layer could not be loaded */
  failed: [layer: AnimatedRasterLayerOptions]
}>()

defineExpose({
  /** Asks once more for the picture that failed */
  retry: () => {
    drawnUrl = undefined
    updateUnlessPaused()
  },
})

const { map } = useMap()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const wmsUrl = `${baseUrl}/wms`
const wmsProvider = new WMSProvider(wmsUrl)

const sourceOptions = ref<ImageSourceSpecification>()
let sourceLayer: AnimatedRasterLayerOptions | undefined
let drawnUrl: string | undefined

onMounted(() => {
  isLoading.value = true
  addHooksToMapObject()
})

onUnmounted(() => {
  isLoading.value = false
  emit('drawn')
  removeHooksFromMapObject()
})

watch(
  () => props.enableDoubleClick,
  () => {
    removeHooksFromMapObject()
    addHooksToMapObject()
  },
)

let isBehind = false
function updateUnlessPaused() {
  isBehind = props.paused
  if (props.paused) emit('blocked')
  else updateSource()
}
const debouncedUpdate = debounce(updateUnlessPaused, 100)
watch(
  () => props.paused,
  (paused) => {
    if (!paused && isBehind) debouncedUpdate()
  },
)

function onMapMoveStart(): void {
  debouncedUpdate.cancel()
  emit('drawn')
}

function onMapMoveEnd(): void {
  debouncedUpdate()
}

function onDataChange(event: MapSourceDataEvent): void {
  if (
    event.sourceId === props.sourceId &&
    event.tile !== undefined &&
    event.isSourceLoaded
  ) {
    map?.setPaintProperty(props.layerId, 'raster-opacity', props.opacity)
  }
}

function onDoubleClick(event: MapLayerMouseEvent | MapLayerTouchEvent): void {
  emit('doubleclick', event)
}

function onStartLoading(e: MapSourceDataEvent | MapStyleDataEvent): void {
  if (e.dataType === 'source' && e.sourceId === props.sourceId) {
    isLoading.value = true
  }
}

// An image source sends its metadata when it has a new image, not on failure
function onNewImage(e: MapSourceDataEvent): void {
  if (e.sourceId !== props.sourceId || e.sourceDataType !== 'metadata') return
  const image = map?.getSource<ImageSource>(props.sourceId)
  if (image?.url === sourceOptions.value?.url && !map?.isMoving()) {
    drawnUrl = image?.url
    emit('drawn', sourceLayer)
  }
}

function onEndLoading(e: MapSourceDataEvent): void {
  if (e.isSourceLoaded && e.sourceId === props.sourceId) {
    isLoading.value = false
  }
}

function onError(e: MapLibreErrorEvent) {
  // NOTE: All maplibre errors are printed to the console
  //       if no error event listener is added. Abort errors
  //       happen mostly when the user moves the map before
  //       the image is loaded. This is almost never an error.
  if (e.error.message.toLowerCase().includes('abort')) {
    return
  }
  console.error(e)
  // MapLibre adds the source to the error, which is not in its types
  if ('sourceId' in e && e.sourceId === props.sourceId) {
    isLoading.value = false
    if (sourceLayer) emit('failed', sourceLayer)
  }
}

function addHooksToMapObject() {
  map?.on('movestart', onMapMoveStart)
  map?.on('moveend', onMapMoveEnd)
  map?.on('sourcedata', onDataChange)
  if (props.enableDoubleClick) {
    map?.on('dblclick', onDoubleClick)
  }
  map?.on('dataloading', onStartLoading)
  map?.on('sourcedata', onEndLoading)
  map?.on('sourcedata', onNewImage)
  map?.on('error', onError)
}

function removeHooksFromMapObject(): void {
  map?.off('movestart', onMapMoveStart)
  map?.off('moveend', onMapMoveEnd)
  map?.off('sourcedata', onDataChange)
  map?.off('dblclick', onDoubleClick)
  map?.off('dataloading', onStartLoading)
  map?.off('sourcedata', onEndLoading)
  map?.off('sourcedata', onNewImage)
  map?.off('error', onError)
}

function getImageSourceOptions(
  time = props.layer.time,
): ImageSourceSpecification | undefined {
  if (!map) return

  let bounds = map.getBounds()
  let { width, height } = map.getCanvas()

  // Check if we have a multiple Earths on the map
  // Then reduce the bounds and image width to contain only one Earth
  if (bounds.getEast() - bounds.getWest() > 360) {
    width = (width * 360) / (bounds.getEast() - bounds.getWest())
    bounds = new LngLatBounds(
      new LngLat(-180, bounds.getSouth()),
      new LngLat(180, bounds.getNorth()),
    )
  }

  const filter: GetMapFilter = {
    ...getFilterFromLayerOptions(props.layer),
    bbox: `${getMercatorBboxFromBounds(bounds)}`,
    // Width and height are in pixels, this can cause the image can be distorted a bit relative to the bbox coordinates
    height: Number(`${height.toFixed(0)}`),
    width: Number(`${width.toFixed(0)}`),
    time: time?.toISOString(),
  }

  const url = wmsProvider.getMapUrl(filter)
  return {
    type: 'image',
    url: url.toString(),
    coordinates: getCoordsFromBounds(bounds),
  }
}

watch(() => props.layer, debouncedUpdate, { immediate: true })
function updateSource() {
  if (!map || map.isMoving()) return

  emit('drawn')
  sourceLayer = toRaw(props.layer)
  sourceOptions.value = getImageSourceOptions()
  emit('request', sourceOptions.value?.url === drawnUrl)
}

const { source } = useSource(props.sourceId, sourceOptions)
useLayer(
  props.layerId,
  () => ({
    type: 'raster',
    id: props.layerId,
    source: props.sourceId,
    paint: {
      // At once, to flip between two pictures. Before the opacity itself
      'raster-opacity-transition': { duration: 0, delay: 0 },
      'raster-opacity': props.opacity ?? 1,
      'raster-fade-duration': 0,
    },
  }),
  source,
)

function getMercatorBboxFromBounds(bounds: LngLatBounds): number[] {
  const sw = toMercator(point(bounds.getSouthWest().toArray()))
  const ne = toMercator(point(bounds.getNorthEast().toArray()))
  return [...sw.geometry.coordinates, ...ne.geometry.coordinates]
}

function getCoordsFromBounds(bounds: LngLatBounds): Coordinates {
  return [
    bounds.getNorthWest().toArray(),
    bounds.getNorthEast().toArray(),
    bounds.getSouthEast().toArray(),
    bounds.getSouthWest().toArray(),
  ]
}
</script>
