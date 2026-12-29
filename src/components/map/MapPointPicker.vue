<template>
  <mgl-marker v-if="point" :coordinates="point" anchor="center">
    <template #marker>
      <span class="map-point" data-testid="map-point" aria-hidden="true" />
    </template>
  </mgl-marker>
  <div
    v-if="enabled"
    class="map-crosshair"
    :class="{ 'map-crosshair--shown': isCrosshairShown }"
    data-testid="map-crosshair"
  >
    <span class="map-crosshair__lines" aria-hidden="true" />
    <span :id="hintId" class="map-crosshair__hint">{{
      t('pointValue.enterReads')
    }}</span>
  </div>
  <!-- Always there, so that a screen reader says a text that appears in it -->
  <div
    class="tw:sr-only"
    :aria-live="quiet ? 'off' : 'polite'"
    data-testid="point-spoken"
  >
    {{ spoken }}
  </div>
</template>

<script setup lang="ts">
/**
 * Picks a point on the map with a click or tap, or with Enter for the middle
 * of the map while that has the keyboard. A double click is left alone.
 */
import { MglMarker } from '@indoorequal/vue-maplibre-gl'
import type { LngLat, MapMouseEvent, Point } from 'maplibre-gl'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { clickableLocationLayerIds, mapIds } from '@/lib/map'
import type { GridPoint } from '@/lib/map/pointValue'
import { useMap } from '@/services/useMap'

/** So long a click can become a double click */
const DOUBLE_CLICK_MS = 350
/** Some people are slower: then the reading is undone */
const SLOW_DOUBLE_CLICK_MS = 700

const props = defineProps<{
  enabled: boolean
  /** The place to mark */
  point?: GridPoint
  /** A click on a location is for the location */
  areLocationsClickable: boolean
  /** Whether another tool of the map uses this place */
  isInUse: (point: Point) => boolean
  /** What was read, for screen readers */
  spoken: string
  /** While playing nothing is announced */
  quiet?: boolean
}>()
const emit = defineEmits<{
  pick: [point: GridPoint]
  /** The last pick was the start of a double click */
  undo: []
}>()

const { t } = useI18n()
const { map } = useMap()

function pick(place: LngLat) {
  // On another copy of the world it is the same place
  const { lng, lat } = place.wrap()
  emit('pick', { lng, lat })
}

function isFree(point: Point): boolean {
  if (!map || !props.enabled || props.isInUse(point)) return false
  const layers = [
    mapIds.coordinate.layer,
    ...(props.areLocationsClickable ? clickableLocationLayerIds : []),
  ].filter((id) => map.getLayer(id))
  return map.queryRenderedFeatures(point, { layers }).length === 0
}

let timer: ReturnType<typeof setTimeout> | undefined
let pickedAt = 0
function onClick(event: MapMouseEvent) {
  clearTimeout(timer)
  if (event.originalEvent.detail > 1 || !isFree(event.point)) return
  timer = setTimeout(() => {
    // oxlint-disable-next-line weboc/no-computer-clock -- times a double click
    pickedAt = Date.now()
    pick(event.lngLat)
  }, DOUBLE_CLICK_MS)
}
function onDoubleClick() {
  clearTimeout(timer)
  // oxlint-disable-next-line weboc/no-computer-clock -- times a double click
  if (Date.now() - pickedAt < SLOW_DOUBLE_CLICK_MS) emit('undo')
  pickedAt = 0
}

// The keyboard: a crosshair in the middle, where the arrow keys move the map
const hasKeyboard = ref(false)
const isCrosshairShown = computed(() => props.enabled && hasKeyboard.value)
const hintId = useId()

function onFocus() {
  hasKeyboard.value = map?.getCanvas().matches(':focus-visible') ?? false
}
function onLeave() {
  hasKeyboard.value = false
}
function onKeydown(event: KeyboardEvent) {
  if (!map || !props.enabled) return
  hasKeyboard.value = true
  if (event.key !== 'Enter' || event.repeat) return
  const center = map.getCenter()
  if (props.isInUse(map.project(center))) return
  event.preventDefault()
  pick(center)
}

const canvas = map?.getCanvas()
watch(
  () => props.enabled,
  (enabled) => {
    if (enabled) canvas?.setAttribute('aria-describedby', hintId)
    else canvas?.removeAttribute('aria-describedby')
  },
  { immediate: true },
)
onMounted(() => {
  map?.on('click', onClick)
  map?.on('dblclick', onDoubleClick)
  canvas?.addEventListener('focus', onFocus)
  canvas?.addEventListener('blur', onLeave)
  canvas?.addEventListener('pointerdown', onLeave)
  canvas?.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  map?.off('click', onClick)
  map?.off('dblclick', onDoubleClick)
  canvas?.removeAttribute('aria-describedby')
  canvas?.removeEventListener('focus', onFocus)
  canvas?.removeEventListener('blur', onLeave)
  canvas?.removeEventListener('pointerdown', onLeave)
  canvas?.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
/* Hollow, so that the colour of the point itself can be seen. On each base map
   one of its two colours stands out. */
.map-point {
  display: block;
  width: 16px;
  height: 16px;
  border: 3px solid var(--ui-primary);
  border-radius: 50%;
  outline: 1.5px solid #fff;
  box-shadow: inset 0 0 0 1.5px #fff;
  pointer-events: none;
}

.map-crosshair {
  position: absolute;
  inset: 50% auto auto 50%;
  z-index: 1;
  pointer-events: none;
  visibility: hidden;
}

.map-crosshair--shown {
  visibility: visible;
}

.map-crosshair__lines::before,
.map-crosshair__lines::after {
  content: '';
  position: absolute;
  background: #000;
  outline: 1px solid #fff;
}

.map-crosshair__lines::before {
  top: -12px;
  left: -1px;
  width: 2px;
  height: 24px;
}

.map-crosshair__lines::after {
  top: -1px;
  left: -12px;
  width: 24px;
  height: 2px;
}

.map-crosshair__hint {
  position: absolute;
  top: 18px;
  padding: 1px 6px;
  border-radius: var(--ui-radius-container);
  color: var(--ui-on-surface);
  background: var(--ui-surface);
  font-size: 0.8rem;
  white-space: nowrap;
  transform: translateX(-50%);
}
</style>
