<template>
  <Teleport v-if="text && container" :to="container">
    <div
      ref="card"
      class="location-card"
      :class="{ 'location-card--opens': canOpen }"
      :style="{ transform }"
      role="tooltip"
      data-testid="location-card"
    >
      <p class="location-card__name">{{ text.name }}</p>
      <p v-if="text.level" class="location-card__level">
        <ThresholdLevelMark :icon="text.level.icon" :color="text.level.color" />
        <span
          >{{ text.level.name
          }}<template v-if="text.parameter">
            · {{ text.parameter }}</template
          ></span
        >
      </p>
      <p v-if="text.peak" class="location-card__peak">{{ text.peak }}</p>
      <p v-if="text.stale" class="location-card__stale">{{ text.stale }}</p>
    </div>
  </Teleport>
  <!-- Always there, so that a screen reader says a text that appears in it -->
  <div class="tw:sr-only" aria-live="polite" data-testid="location-spoken">
    {{ isAsked ? text?.spoken : '' }}
  </div>
</template>

<script setup lang="ts">
/**
 * A card next to the location that the user points at, with its name, its
 * level and when that peaks. It asks FEWS for nothing. The pointer can go to
 * it; a click on it is one on its location, and never for the map below it.
 */
import type { Location } from '@deltares/fews-pi-requests'
import { useEventListener } from '@vueuse/core'
import type { FeatureCollection, Geometry } from 'geojson'
import type { Point } from 'maplibre-gl'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import ThresholdLevelMark from '@/components/thresholds/ThresholdLevelMark.vue'
import { getCardPosition } from '@/lib/map/cardPosition'
import { getLocationPlace } from '@/lib/map/locationAt'
import type { ThresholdKey } from '@/lib/thresholds/thresholdKey'
import { useLocationCard } from '@/services/useLocationCard'
import { useMap } from '@/services/useMap'
import {
  usePointedLocation,
  type AskedLocation,
} from '@/services/usePointedLocation'

const props = defineProps<{
  enabled: boolean
  geojson: FeatureCollection<Geometry, Location>
  /** The locations that are drawn now */
  drawnIds?: ReadonlySet<string>
  selectedIds: string[]
  thresholdKey?: ThresholdKey
  /** The location that was asked for in the list */
  asked?: AskedLocation
  /** Whether a click on a location opens its chart */
  canOpen: boolean
  findAt: (point: Point, slack?: number) => string | undefined
  isInUse: (point: Point) => boolean
}>()

const emit = defineEmits<{
  /** As a click on the location; `isAdded` with the key to select several */
  open: [locationId: string, isAdded: boolean]
}>()

const { map } = useMap()
const container = map?.getCanvasContainer()
const card = useTemplateRef<HTMLElement>('card')
const { textOf } = useLocationCard(() => props.thresholdKey)

const { pointed, close, dismiss } = usePointedLocation({
  map,
  enabled: () => props.enabled,
  findAt: (point, slack) => props.findAt(point, slack),
  isInUse: (point) => props.isInUse(point),
  asked: () => props.asked,
  isInCard: (target) =>
    target instanceof Node && !!card.value?.contains(target),
})

// Not of a location that a filter or the zoom has taken off the map
const feature = computed(() => {
  const id = pointed.value?.locationId
  if (!id || !props.drawnIds?.has(id)) return undefined
  return props.geojson.features.find(
    ({ properties }) => properties.locationId === id,
  )
})
watch([pointed, feature], ([pointed, feature]) => {
  if (pointed && !feature) close()
})

/** The second click of a double click is no longer on the card */
const DOUBLE_CLICK_MS = 500
/** In px; a finger is not exact */
const DOUBLE_CLICK_REACH = 16
let lastClick: { time: number; x: number; y: number } | undefined
/** Whether the last press was on the card */
let isPressed = false
function onClick({ ctrlKey, metaKey, clientX, clientY }: MouseEvent) {
  const locationId = pointed.value?.locationId
  if (!locationId || !props.canOpen) return
  lastClick = { time: performance.now(), x: clientX, y: clientY }
  dismiss()
  emit('open', locationId, ctrlKey || metaKey)
}
// The map listens on the element around the card, so these stop here. The card
// itself never has the keyboard: that opens a chart with Enter in the list of
// locations in this part of the map (LocationsOnMap.vue)
const HELD_EVENTS = [
  'mousedown',
  'click',
  'dblclick',
  'touchstart',
  'touchmove',
  'touchend',
]
function onCardEvent(event: Event) {
  // First, as the card can be gone after the click
  event.stopPropagation()
  if (event.type === 'click') onClick(event as MouseEvent)
}
useEventListener(card, HELD_EVENTS, onCardEvent, { passive: true })

function isSecondClick({ clientX, clientY }: MouseEvent): boolean {
  if (!lastClick) return false
  const { time, x, y } = lastClick
  return (
    performance.now() - time < DOUBLE_CLICK_MS &&
    Math.hypot(clientX - x, clientY - y) < DOUBLE_CLICK_REACH
  )
}
/** Before the map: what belongs to the card is not a click on the map */
function skipClickOfCard(event: MouseEvent) {
  const isOnCard = !!card.value?.contains(event.target as Node)
  if (event.type === 'mousedown') isPressed = isOnCard
  if (isOnCard) return
  // Released next to the card, the browser gives the click to what is around it
  if (isPressed || isSecondClick(event)) event.stopPropagation()
}
const CLICKS = ['mousedown', 'click', 'dblclick'] as const
CLICKS.forEach((type) =>
  container?.addEventListener(type, skipClickOfCard, true),
)

const place = computed(() => {
  if (!feature.value) return undefined
  const at = pointed.value?.at
  const own = getLocationPlace(feature.value)
  // An area is told about where the pointer is
  if (!own || (at && feature.value.geometry.type !== 'Point')) return at
  // On the copy of the world that the user looks at
  const near = at?.lng ?? map?.getCenter().lng ?? own.lng
  return { ...own, lng: own.lng + Math.round((near - own.lng) / 360) * 360 }
})
const text = computed(() =>
  feature.value && place.value ? textOf(feature.value.properties) : undefined,
)

/** Not for the mouse or a finger on the map */
const isAsked = computed(
  () => pointed.value?.by === 'keyboard' || pointed.value?.by === 'list',
)

const transform = ref('')
/** From the location to the corner of the card, in px */
let offset = { x: 0, y: 0 }

function follow() {
  if (!map || !place.value) return
  const { x, y } = map.project(place.value)
  transform.value = `translate(${Math.round(x + offset.x)}px, ${Math.round(y + offset.y)}px)`
}

/** Finds the side with room for the card */
function placeCard() {
  if (!map || !card.value || !place.value) return
  const frame = map.getContainer()
  const origin = frame.getBoundingClientRect()
  const { x, y } = map.project(place.value)
  const { locationId } = pointed.value!
  const corner = getCardPosition(
    { x, y },
    { width: card.value.offsetWidth, height: card.value.offsetHeight },
    { width: frame.clientWidth, height: frame.clientHeight },
    // The marker of a selected location stands on it
    props.selectedIds.includes(locationId),
    (left, top) =>
      !!container?.contains(
        document.elementFromPoint(origin.left + left, origin.top + top),
      ),
  )
  offset = { x: corner.x - x, y: corner.y - y }
  follow()
}

watch([text, place], () => void nextTick(placeCard))
map?.on('move', follow)
map?.on('moveend', placeCard)
onBeforeUnmount(() => {
  map?.off('move', follow)
  map?.off('moveend', placeCard)
  CLICKS.forEach((type) =>
    container?.removeEventListener(type, skipClickOfCard, true),
  )
})
</script>

<style scoped>
.location-card {
  position: absolute;
  top: 0;
  left: 0;
  /* Above the markers of the map and the elevation slider */
  z-index: 3;
  width: max-content;
  max-width: min(300px, calc(100% - 16px));
  padding: 6px 10px;
  color: var(--ui-on-surface);
  background: var(--ui-surface);
  border: var(--ui-border-width) solid var(--ui-border);
  border-radius: var(--ui-radius-container);
  box-shadow: var(--ui-shadow-raised);
  font-size: var(--ui-font-size);
  line-height: 1.35;
  overflow-wrap: anywhere;
  cursor: default;
}

.location-card--opens {
  cursor: pointer;
}

.location-card > p {
  margin: 0;
}

.location-card__name {
  font-weight: 700;
}

.location-card__level {
  display: flex;
  gap: 5px;
  align-items: center;
}

.location-card__peak {
  font-variant-numeric: tabular-nums;
}

.location-card__stale {
  color: var(--ui-muted);
}
</style>
