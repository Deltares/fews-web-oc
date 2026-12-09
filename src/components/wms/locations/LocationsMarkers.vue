<template>
  <mgl-marker
    v-for="(coordinates, index) in selectedLocationsCoordinates"
    :key="index"
    :coordinates="coordinates"
    :offset="[0, 4]"
    anchor="bottom"
  >
    <template #marker>
      <UiIcon name="mdi-map-marker" size="32px" class="text-shadow" />
    </template>
  </mgl-marker>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { MglMarker } from '@indoorequal/vue-maplibre-gl'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { computed } from 'vue'
import { LngLat } from 'maplibre-gl'
import type { ExtendedLocation } from '@/lib/map'

interface Props {
  geojson: FeatureCollection<Geometry, ExtendedLocation>
  selectedLocationIds: string[]
}

const props = defineProps<Props>()

const selectedLocationsCoordinates = computed(() => {
  const selectedIds = new Set(props.selectedLocationIds)
  const selectedLocations = props.geojson.features.filter((feature) =>
    selectedIds.has(feature.properties.locationId),
  )

  return selectedLocations
    .flatMap(getLngLatForFeature)
    .filter((lngLat) => lngLat !== undefined)
})

function getLngLatForFeature(feature: Feature<Geometry, ExtendedLocation>) {
  const geometry = feature.geometry
  if (geometry.type === 'Point') {
    const lng = geometry.coordinates[0]
    const lat = geometry.coordinates[1]

    return new LngLat(lng, lat)
  }

  const properties = feature.properties
  if (properties.lon && properties.lat) {
    const lng = +properties.lon
    const lat = +properties.lat

    return new LngLat(lng, lat)
  }
}
</script>

<style scoped>
.text-shadow {
  text-shadow: 0 0 5px var(--theme-color);
}
</style>
