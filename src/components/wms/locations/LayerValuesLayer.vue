<template></template>

<script setup lang="ts">
import type { SymbolLayerSpecification } from 'maplibre-gl'
import type { FeatureCollection, Point } from 'geojson'
import { computed } from 'vue'
import { useLayer, useSource } from '@/services/useLayer'
import { useMapIsDark } from '@/services/useMapIsDark'
import { mapIds } from '@/lib/map'
import type { LayerLocationValueProperties } from '@/services/useLayerLocationValues'

interface Props {
  geojson: FeatureCollection<Point, LayerLocationValueProperties>
}

const props = defineProps<Props>()
const isDark = useMapIsDark()

const { source } = useSource(mapIds.layerValues.source, () => ({
  type: 'geojson',
  data: props.geojson,
}))

const layout: SymbolLayerSpecification['layout'] = {
  'text-field': ['get', 'label'],
  'text-size': 13,
  'text-overlap': 'never',
  'text-padding': 4,
  'text-anchor': 'center',
}

const paint = computed<SymbolLayerSpecification['paint']>(() => ({
  'text-color': isDark.value ? 'rgb(255,255,255)' : 'rgb(0,0,0)',
  'text-halo-color': isDark.value ? 'rgb(0,0,0)' : 'rgb(255,255,255)',
  'text-halo-width': 1.5,
}))

useLayer(
  mapIds.layerValues.layer,
  () => ({
    id: mapIds.layerValues.layer,
    type: 'symbol',
    source: mapIds.layerValues.source,
    layout,
    paint: paint.value,
  }),
  () => source.value,
)
</script>
