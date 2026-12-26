<template></template>

<script setup lang="ts">
import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  Source,
} from 'maplibre-gl'
import { computed } from 'vue'
import { byEmphasis, drawOrder, iconOpacity } from '@/lib/map'
import { useLayer } from '@/services/useLayer'

interface Props {
  layerId: string
  sourceId: string
  source: Source | undefined
  isDark: boolean
  visibilityFilter: ExpressionSpecification
  /** Those of the selected levels; none without a level */
  emphasizedIds?: string[]
}

const props = defineProps<Props>()

const paint = computed<CircleLayerSpecification['paint']>(() => {
  const opacity = iconOpacity(props.emphasizedIds, props.isDark)
  return {
    'circle-radius': byEmphasis(props.emphasizedIds, 5, 4, 3.5),
    'circle-color': '#dfdfdf',
    'circle-stroke-color': 'black',
    'circle-stroke-width': 1.5,
    'circle-opacity': opacity,
    'circle-stroke-opacity': opacity,
  }
})

const layout = computed<CircleLayerSpecification['layout']>(() => ({
  'circle-sort-key': drawOrder(props.emphasizedIds),
}))

const filter = computed<CircleLayerSpecification['filter']>(() => [
  'all',
  ['!', ['has', 'iconName']],
  ['==', ['geometry-type'], 'Point'],
  props.visibilityFilter,
])

useLayer(
  props.layerId,
  () => ({
    id: props.layerId,
    type: 'circle',
    paint: paint.value,
    layout: layout.value,
    filter: filter.value,
    source: props.sourceId,
  }),
  () => props.source,
)
</script>
