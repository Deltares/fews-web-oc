<template>
  <LocationsFillLayer
    v-if="showLocations"
    :layerId="mapIds.location.layer.fill"
    :sourceId="mapIds.location.source"
    :source="source"
    :selectedLocationIds="selectedLocationIds"
    :isDark="isDark"
    :hoveredStateId="hoveredStateId"
    :visibilityFilter="visibilityFilter"
  />

  <LocationsLineLayer
    v-if="showLocations"
    :layerId="mapIds.location.layer.line"
    :sourceId="mapIds.location.source"
    :source="source"
    :isDark="isDark"
    :visibilityFilter="visibilityFilter"
  />

  <LocationsCircleLayer
    v-if="showLocations"
    :layerId="mapIds.location.layer.circle"
    :sourceId="mapIds.location.source"
    :source="source"
    :visibilityFilter="visibilityFilter"
  />

  <LocationsSymbolLayer
    v-if="showLocations"
    :layerId="mapIds.location.layer.symbol"
    :sourceId="mapIds.location.source"
    :isDark="isDark"
    :source="source"
    :selectedLocationIds="selectedChildLocationIds"
    :visibilityFilter="visibilityFilter"
    :showNames="showNames"
  />
  <LocationsSymbolLayer
    v-if="showLocations"
    :layerId="mapIds.location.layer.childSymbol"
    :sourceId="mapIds.location.source"
    :isDark="isDark"
    :source="source"
    child
    :selectedLocationIds="selectedChildLocationIds"
    :visibilityFilter="visibilityFilter"
    :showNames="showNames"
  />

  <LocationsTextLayer
    v-if="showLocations"
    :layerId="mapIds.location.layer.text"
    :sourceId="mapIds.location.source"
    :source="source"
    :isDark="isDark"
    :selectedLocationIds="selectedChildLocationIds"
    :visibilityFilter="visibilityFilter"
    :showNames="showNames"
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
  isLocationVisible,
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
  selectedLocationCategories?: string[]
  thresholdFilter?: LocationThresholdFilter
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
  selectedLocationCategories: () => [],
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

// Category, threshold, and name changes are handled by layers. Only zoom bounds
// change the source features, preserving per-location zoom settings.
const sourceGeojson = computed(() => {
  const geojson = addPropertiesToLocationGeojson(props.locationsGeoJson)
  return {
    ...geojson,
    features: geojson.features.filter((feature) =>
      isLocationVisibleAtZoom(
        feature.properties,
        zoom.value,
        props.settings.minZoom,
        props.settings.maxZoom,
      ),
    ),
  }
})

const visibilityFilter = computed(() =>
  getLocationVisibilityFilter(
    props.selectedLocationCategories,
    props.thresholdFilter,
  ),
)

const visibleGeojson = computed(() => ({
  ...sourceGeojson.value,
  features: sourceGeojson.value.features.filter((feature) =>
    isLocationVisible(
      feature.properties,
      props.selectedLocationCategories,
      props.thresholdFilter,
    ),
  ),
}))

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

const emit = defineEmits(['click'])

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
    // Sort by properties.sortKey and the order of the layers
    features.sort((a, b) => {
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
