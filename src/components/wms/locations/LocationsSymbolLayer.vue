<template></template>

<script setup lang="ts">
import type {
  ExpressionSpecification,
  Source,
  SymbolLayerSpecification,
} from 'maplibre-gl'
import {
  byEmphasis,
  drawOrder,
  iconOpacity,
  placementOrder,
  shouldBehaveLikeChildFilter,
} from '@/lib/map'
import { computed } from 'vue'
import { useLayer } from '@/services/useLayer'

interface Props {
  layerId: string
  sourceId: string
  source: Source | undefined
  isDark: boolean
  child?: boolean
  selectedLocationIds: string[]
  visibilityFilter: ExpressionSpecification
  showNames: boolean
  /** Those of the selected levels; none without a level */
  emphasizedIds?: string[]
}

const props = defineProps<Props>()

const filter = computed<SymbolLayerSpecification['filter']>(() => [
  'all',
  ['has', 'webocIcon'],
  ['==', ['geometry-type'], 'Point'],
  shouldBehaveLikeChildFilter(props.child, props.selectedLocationIds),
  props.visibilityFilter,
])

const baseLayout = computed<SymbolLayerSpecification['layout']>(() => ({
  'icon-image': ['get', 'webocIcon'],
  'icon-size': byEmphasis(props.emphasizedIds, 1, 0.8, 0.7),
}))

// This symbol layer is for the child locations and can't overlap other symbols.
// It also contains its own text since we never want to show the text of the
// child layer without the icon.
const childLayout = computed<SymbolLayerSpecification['layout']>(() => ({
  ...baseLayout.value,
  // Where there is room for one, a crossing goes before a location without
  'symbol-sort-key': placementOrder(props.emphasizedIds),
  'icon-overlap': 'never',
  'text-optional': true,
  'text-field': props.showNames
    ? byEmphasis<string | ExpressionSpecification>(
        props.emphasizedIds,
        ['get', 'locationName'],
        '',
        '',
      )
    : '',
  'text-size': 12,
  'text-overlap': 'never',
  'text-justify': 'auto',
  'text-anchor': 'right',
  'text-max-width': 15,
  'text-offset': [-0.5, 0],
}))

const parentLayout = computed<SymbolLayerSpecification['layout']>(() => ({
  ...baseLayout.value,
  'symbol-sort-key': drawOrder(props.emphasizedIds),
  'icon-overlap': 'always',
}))

const layout = computed<SymbolLayerSpecification['layout']>(() => {
  return props.child ? childLayout.value : parentLayout.value
})

const paint = computed<SymbolLayerSpecification['paint']>(() => {
  return {
    'icon-opacity': iconOpacity(props.emphasizedIds, props.isDark),
    'text-color': props.isDark ? 'rgb(255,255,255)' : 'rgb(0,0,0)',
    'text-halo-color': props.isDark ? 'rgb(0,0,0)' : 'rgb(255,255,255)',
    'text-halo-width': 1,
    'text-halo-blur': 1,
    'text-translate': [-10, 0],
  }
})

useLayer(
  props.layerId,
  () => ({
    id: props.layerId,
    type: 'symbol',
    filter: filter.value,
    layout: layout.value,
    paint: paint.value,
    source: props.sourceId,
  }),
  () => props.source,
)
</script>
