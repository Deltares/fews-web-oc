<template></template>

<script setup lang="ts">
/**
 * A quiet ring around the locations of a selected level that has no icon, so
 * that they can be told from the others.
 */
import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  Source,
} from 'maplibre-gl'
import { computed } from 'vue'
import { needsMark } from '@/lib/map'
import { useLayer } from '@/services/useLayer'

interface Props {
  layerId: string
  sourceId: string
  source: Source | undefined
  isDark: boolean
  visibilityFilter: ExpressionSpecification
  emphasizedIds: string[]
}

const props = defineProps<Props>()

const filter = computed<CircleLayerSpecification['filter']>(() => [
  'all',
  ['==', ['geometry-type'], 'Point'],
  needsMark(props.emphasizedIds),
  props.visibilityFilter,
])

const paint = computed<CircleLayerSpecification['paint']>(() => ({
  'circle-radius': 12,
  'circle-color': props.isDark ? 'black' : 'white',
  'circle-opacity': 0,
  'circle-stroke-color': props.isDark ? 'white' : 'black',
  'circle-stroke-width': 1.5,
}))

useLayer(
  props.layerId,
  () => ({
    id: props.layerId,
    type: 'circle',
    paint: paint.value,
    filter: filter.value,
    source: props.sourceId,
  }),
  () => props.source,
)
</script>
