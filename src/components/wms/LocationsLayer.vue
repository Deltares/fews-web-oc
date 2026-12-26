<template>
  <LocationsFillLayer
    v-if="hasLayers"
    :layerId="mapIds.location.layer.fill"
    :sourceId="mapIds.location.source"
    :source="source"
    :selectedLocationIds="selectedLocationIds"
    :isDark="isDark"
    :hoveredStateId="hoveredStateId"
    :visibilityFilter="visibilityFilter"
  />

  <LocationsLineLayer
    v-if="hasLayers"
    :layerId="mapIds.location.layer.line"
    :sourceId="mapIds.location.source"
    :source="source"
    :isDark="isDark"
    :visibilityFilter="visibilityFilter"
    :emphasizedIds="emphasizedIds"
  />

  <LocationsCircleLayer
    v-if="hasLayers"
    :layerId="mapIds.location.layer.circle"
    :sourceId="mapIds.location.source"
    :source="source"
    :isDark="isDark"
    :visibilityFilter="visibilityFilter"
    :emphasizedIds="emphasizedIds"
  />

  <LocationsSymbolLayer
    v-if="hasLayers"
    :layerId="mapIds.location.layer.symbol"
    :sourceId="mapIds.location.source"
    :isDark="isDark"
    :source="source"
    :selectedLocationIds="selectedChildLocationIds"
    :visibilityFilter="visibilityFilter"
    :showNames="showNames"
    :emphasizedIds="emphasizedIds"
  />
  <LocationsSymbolLayer
    v-if="hasLayers"
    :layerId="mapIds.location.layer.childSymbol"
    :sourceId="mapIds.location.source"
    :isDark="isDark"
    :source="source"
    child
    :selectedLocationIds="selectedChildLocationIds"
    :visibilityFilter="visibilityFilter"
    :showNames="showNames"
    :emphasizedIds="emphasizedIds"
  />

  <LocationsMarkLayer
    v-if="hasLayers && emphasizedIds"
    :layerId="mapIds.location.layer.mark"
    :sourceId="mapIds.location.source"
    :source="source"
    :isDark="isDark"
    :visibilityFilter="visibilityFilter"
    :emphasizedIds="emphasizedIds"
  />

  <LocationsTextLayer
    v-if="hasLayers"
    :layerId="mapIds.location.layer.text"
    :sourceId="mapIds.location.source"
    :source="source"
    :isDark="isDark"
    :selectedLocationIds="selectedChildLocationIds"
    :namedFirstIds="selectedPointIds"
    :visibilityFilter="visibilityFilter"
    :showNames="showNames"
    :emphasizedIds="emphasizedIds"
  />

  <LocationsMarkers
    :geojson="visibleGeojson"
    :selectedLocationIds="selectedLocationIds"
  />
</template>

<script setup lang="ts">
import LocationsFillLayer from '@/components/wms/locations/LocationsFillLayer.vue'
import LocationsLineLayer from '@/components/wms/locations/LocationsLineLayer.vue'
import LocationsCircleLayer from '@/components/wms/locations/LocationsCircleLayer.vue'
import LocationsSymbolLayer from '@/components/wms/locations/LocationsSymbolLayer.vue'
import LocationsTextLayer from '@/components/wms/locations/LocationsTextLayer.vue'
import LocationsMarkLayer from '@/components/wms/locations/LocationsMarkLayer.vue'
import LocationsMarkers from '@/components/wms/locations/LocationsMarkers.vue'
import type { FeatureCollection, Geometry } from 'geojson'
import type { Location } from '@deltares/fews-pi-requests'
import {
  type MapGeoJSONFeature,
  type MapLayerMouseEvent,
  type MapLayerTouchEvent,
} from 'maplibre-gl'
import { computed, onBeforeMount, onBeforeUnmount, ref, watch } from 'vue'
import { addLocationIconsToMap } from '@/lib/location-icons'
import { useMapIsDark } from '@/services/useMapIsDark'
import { useUserSettingsStore } from '@/stores/userSettings'
import {
  mapIds,
  clickableLocationLayerIds,
  addPropertiesToLocationGeojson,
  isLocationVisibleAtZoom,
  getLocationVisibilityFilter,
  createLocationVisibility,
  type LocationThresholdFilter,
} from '@/lib/map'
import { useMap } from '@/services/useMap'
import { useSource } from '@/services/useLayer'
import {
  defaultMapSettings,
  type DeepRequiredMapSettings,
} from '@/lib/topology/componentSettings'

const userSettings = useUserSettingsStore()
const isDark = useMapIsDark()
const { map, zoom } = useMap()

interface Props {
  locationsGeoJson?: FeatureCollection<Geometry, Location>
  selectedLocationIds?: string[]
  hiddenLocationCategories?: string[]
  /** The locations of the selected levels; the others are dimmed */
  thresholdFilter?: LocationThresholdFilter
  /** The others are left out instead */
  hideOthers?: boolean
  showLocations?: boolean
  settings?: DeepRequiredMapSettings['locationsLayer']
}

const props = withDefaults(defineProps<Props>(), {
  locationsGeoJson: () => ({
    type: 'FeatureCollection',
    features: [],
  }),
  settings: () => defaultMapSettings.locationsLayer,
  selectedLocationIds: () => [],
  hiddenLocationCategories: () => [],
  showLocations: () => true,
})

const showNames = computed(() => {
  const showNamesUserSetting = Boolean(
    userSettings.get('ui.map.showLocationNames')?.value ?? false,
  )
  const showNamesComponentSetting = props.settings.locationNames
  return showNamesUserSetting && showNamesComponentSetting
})

const locationsClickable = computed(() => props.settings.singleClickAction)

// The selected locations stay on the map whatever is filtered or switched off
const hasLayers = computed(
  () => props.showLocations || props.selectedLocationIds.length > 0,
)

function isSameList<T>(list: T[] | undefined, other: T[]): list is T[] {
  return (
    list?.length === other.length &&
    other.every((item, index) => item === list[index])
  )
}

const allGeojson = computed(() =>
  addPropertiesToLocationGeojson(props.locationsGeoJson),
)

// Category, threshold, and name changes are handled by layers. Only zoom bounds
// change the source features, preserving per-location zoom settings. A selected
// location outside its bounds stays in the source.
const sourceGeojson = computed<typeof allGeojson.value>((previous) => {
  const selected = new Set(props.selectedLocationIds)
  const features = allGeojson.value.features.filter(
    (feature) =>
      selected.has(feature.properties.locationId) ||
      isLocationVisibleAtZoom(
        feature.properties,
        zoom.value,
        props.settings.minZoom,
        props.settings.maxZoom,
      ),
  )
  // Not sent to the map again when nothing enters or leaves
  return previous && isSameList(previous.features, features)
    ? previous
    : { ...allGeojson.value, features }
})

const hidingFilter = computed(() =>
  props.hideOthers ? props.thresholdFilter : undefined,
)

const passesFilters = computed(() =>
  createLocationVisibility(props.hiddenLocationCategories, hidingFilter.value),
)

// Only those a filter hides: the layer filters stay as they are on a selection
// otherwise, since changing a symbol filter reloads the source tiles
const keptLocationIds = computed<string[]>((previous) => {
  const selected = new Set(props.selectedLocationIds)
  const ids = sourceGeojson.value.features
    .filter(
      ({ properties }) =>
        selected.has(properties.locationId) &&
        !(props.showLocations && passesFilters.value(properties)),
    )
    .map((feature) => feature.properties.locationId)
  return isSameList(previous, ids) ? previous : ids
})

const visibilityFilter = computed(() =>
  getLocationVisibilityFilter(
    props.hiddenLocationCategories,
    hidingFilter.value,
    keptLocationIds.value,
    props.showLocations,
  ),
)

// The selected locations are not dimmed. As above, a selection that changes
// nothing keeps the list, since the order of the icons depends on it.
const emphasizedIds = computed<string[] | undefined>((previous) => {
  if (!props.thresholdFilter) return undefined
  const { locationIds } = props.thresholdFilter
  const matches = new Set(locationIds)
  const others = props.selectedLocationIds.filter((id) => !matches.has(id))
  const ids = [...locationIds, ...others]
  return isSameList(previous, ids) ? previous : ids
})

const visibleGeojson = computed(() => {
  const kept = new Set(keptLocationIds.value)
  return {
    ...sourceGeojson.value,
    features: sourceGeojson.value.features.filter(
      ({ properties }) =>
        kept.has(properties.locationId) ||
        (props.showLocations && passesFilters.value(properties)),
    ),
  }
})

const childLocationIds = computed(
  () =>
    new Set(
      visibleGeojson.value.features
        .filter(
          (feature) =>
            feature.geometry.type === 'Point' &&
            'parentLocationId' in feature.properties,
        )
        .map((feature) => feature.properties.locationId),
    ),
)

const selectedChildLocationIds = computed<string[]>((previous) => {
  const ids = props.selectedLocationIds.filter((id) =>
    childLocationIds.value.has(id),
  )
  // Changing symbol filters reloads source tiles, so polygon selection must
  // leave these filters unchanged.
  return previous &&
    previous.length === ids.length &&
    ids.every((id, index) => id === previous[index])
    ? previous
    : ids
})

// Only points have a name from the text layer, so selecting an area leaves its
// layout as it is
const selectedPointIds = computed<string[]>((previous) => {
  const selected = new Set(props.selectedLocationIds)
  const ids = visibleGeojson.value.features
    .filter(
      (feature) =>
        feature.geometry.type === 'Point' &&
        selected.has(feature.properties.locationId),
    )
    .map((feature) => feature.properties.locationId)
  return isSameList(previous, ids) ? previous : ids
})

const emit = defineEmits<{
  click: [event: MapLayerMouseEvent | MapLayerTouchEvent]
  /** The ids of the locations that are drawn; none once there is no layer */
  drawn: [locationIds: ReadonlySet<string> | undefined]
}>()

const drawnLocationIds = computed<ReadonlySet<string>>((previous) => {
  const ids = new Set(
    visibleGeojson.value.features.map(
      (feature) => feature.properties.locationId,
    ),
  )
  return previous?.size === ids.size && [...ids].every((id) => previous.has(id))
    ? previous
    : ids
})

watch(drawnLocationIds, (ids) => emit('drawn', ids), { immediate: true })

const { source } = useSource(mapIds.location.source, () => ({
  type: 'geojson',
  data: sourceGeojson.value,
  promoteId: 'locationId',
}))

watch(sourceGeojson, () => {
  addLocationIcons()
})

onBeforeMount(() => {
  addHooksToMapObject()
  addLocationIcons()
})

onBeforeUnmount(() => {
  emit('drawn', undefined)
  removeHooksFromMapObject()
})

watch(locationsClickable, () => {
  removeHooksFromMapObject()
  addHooksToMapObject()
})

function addLocationIcons() {
  if (!map) return

  addLocationIconsToMap(map, sourceGeojson.value).catch((error) =>
    console.error(`Failed to add location icons to the map: ${error}`),
  )
}

function clickHandler(event: MapLayerMouseEvent | MapLayerTouchEvent): void {
  if (map && locationsClickable.value) {
    const layers = clickableLocationLayerIds.filter((layerId) =>
      map.getLayer(layerId),
    )
    const features = map.queryRenderedFeatures(event.point, {
      layers,
    })
    if (!features.length) return
    // Points before the areas around them, and of the points one that is not
    // dimmed; then by the order of the layers and properties.sortKey
    const emphasized = emphasizedIds.value && new Set(emphasizedIds.value)
    const rank = ({ geometry, properties }: MapGeoJSONFeature) => {
      if (geometry.type !== 'Point') return 2
      return emphasized?.has(properties.locationId) === false ? 1 : 0
    }
    features.sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b)
      const aLayerIndex = layers.indexOf(a.layer.id)
      const bLayerIndex = layers.indexOf(b.layer.id)
      if (aLayerIndex !== bLayerIndex) {
        return aLayerIndex - bLayerIndex
      }
      return b.properties.sortKey - a.properties.sortKey
    })
    event.features = features
    onLocationClick(event)
  }
}

function setCursorPointer() {
  if (map) map.getCanvas().style.cursor = 'pointer'
}

function unsetCursorPointer() {
  if (map) map.getCanvas().style.cursor = ''
}

const hoveredStateId = ref<string>()

function onFillMouseLeave() {
  hoveredStateId.value = undefined
}

function onFillMouseMove(
  e: MapLayerMouseEvent & { features?: MapGeoJSONFeature[] },
) {
  hoveredStateId.value = e.features?.[0]?.properties.locationId
}

function onLocationClick(event: MapLayerMouseEvent | MapLayerTouchEvent): void {
  emit('click', event)
}

function addHooksToMapObject() {
  if (map) {
    if (locationsClickable.value) {
      for (const layerId of clickableLocationLayerIds) {
        map.on('click', layerId, clickHandler)
        map.on('mouseenter', layerId, setCursorPointer)
        map.on('mouseleave', layerId, unsetCursorPointer)
      }
    }

    map.on('mousemove', mapIds.location.layer.fill, onFillMouseMove)
    map.on('mouseleave', mapIds.location.layer.fill, onFillMouseLeave)
    map.on('style.load', addLocationIcons)
  }
}

function removeHooksFromMapObject() {
  if (map) {
    for (const layerId of clickableLocationLayerIds) {
      map.off('click', layerId, clickHandler)
      map.off('mouseenter', layerId, setCursorPointer)
      map.off('mouseleave', layerId, unsetCursorPointer)
    }

    map.off('mousemove', mapIds.location.layer.fill, onFillMouseMove)
    map.off('mouseleave', mapIds.location.layer.fill, onFillMouseLeave)
    map.off('style.load', addLocationIcons)
  }
}
</script>
