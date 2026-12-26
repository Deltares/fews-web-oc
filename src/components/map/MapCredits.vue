<template></template>

<script setup lang="ts">
/**
 * The credits of the base map. On a narrow map, where the other controls need
 * the room, they start as their icon; opened they lie over these controls.
 */
import { AttributionControl } from 'maplibre-gl'
import { onBeforeUnmount } from 'vue'
import { useMap } from '@/services/useMap'

/** Of the map, in px: up to here MapLibre keeps its credits compact too */
const MAX_NARROW = 640

const { map } = useMap()
const credits = new AttributionControl({ compact: true })

if (map) {
  map.addControl(credits, 'top-right')
  if (map.getContainer().clientWidth <= MAX_NARROW) {
    // MapLibre opens compact credits when it adds this class itself
    map
      .getContainer()
      .querySelector('.maplibregl-ctrl-top-right > .maplibregl-ctrl-attrib')
      ?.classList.add('maplibregl-compact', 'map-credits--narrow')
  }
}

onBeforeUnmount(() => {
  if (map?.hasControl(credits)) map.removeControl(credits)
})
</script>

<style>
/* Over the controls of the WebOC, see .mapcomponent__controls-container */
.maplibregl-ctrl-top-right:has(> .map-credits--narrow.maplibregl-compact-show) {
  z-index: 4;
}
</style>
