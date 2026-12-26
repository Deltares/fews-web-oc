<template></template>

<script setup lang="ts">
/** Moves the map to a location the user asked for, when it cannot be seen */
import type { Location } from '@deltares/fews-pi-requests'
import type { FeatureCollection, Geometry } from 'geojson'
import type { DeepRequiredMapSettings } from '@/lib/topology/componentSettings'
import { useShowOnMap, type ShowOnMapRequest } from '@/services/useShowOnMap'

const props = defineProps<{
  request?: ShowOnMapRequest
  geojson: FeatureCollection<Geometry, Location>
  settings: DeepRequiredMapSettings['locationsLayer']
}>()

useShowOnMap({
  request: () => props.request,
  geojson: () => props.geojson,
  settings: () => props.settings,
})
</script>
