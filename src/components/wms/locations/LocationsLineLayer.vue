<template></template>

<script setup lang="ts">
import type {
  ExpressionSpecification,
  LineLayerSpecification,
  Source,
} from 'maplibre-gl'
import { computed } from 'vue'
import { useLayer } from '@/services/useLayer'
import { byEmphasis, getSubLayerId, locationOpacity } from '@/lib/map'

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

const filter = computed<LineLayerSpecification['filter']>(() => [
  'all',
  // Areas and lines
  ['!=', ['geometry-type'], 'Point'],
  props.visibilityFilter,
])

const haloPaint = computed<LineLayerSpecification['paint']>(() => ({
  'line-color': props.isDark ? 'black' : 'white',
  'line-width': 6,
  'line-blur': 2,
  'line-opacity': [
    'case',
    ['boolean', ['feature-state', 'selected'], false],
    0.9,
    // Keeps the outline of a match readable on any base map and over a grid
    props.emphasizedIds ? byEmphasis(props.emphasizedIds, 0.9, 0, 0) : 0,
  ],
}))

/** A line is all there is to see of its location, unlike that of an area */
const baseWidth: ExpressionSpecification = [
  'case',
  ['==', ['geometry-type'], 'LineString'],
  1.5,
  0.5,
]

const paint = computed<LineLayerSpecification['paint']>(() => ({
  'line-color': props.isDark ? 'white' : 'black',
  'line-width': props.emphasizedIds
    ? byEmphasis<number | ExpressionSpecification>(
        props.emphasizedIds,
        2.5,
        baseWidth,
        baseWidth,
      )
    : baseWidth,
  'line-opacity': locationOpacity(props.emphasizedIds),
}))

useLayer(
  getSubLayerId(props.layerId, 'halo'),
  () => ({
    id: getSubLayerId(props.layerId, 'halo'),
    type: 'line',
    paint: haloPaint.value,
    filter: filter.value,
    source: props.sourceId,
  }),
  () => props.source,
)

useLayer(
  props.layerId,
  () => ({
    id: props.layerId,
    type: 'line',
    paint: paint.value,
    filter: filter.value,
    source: props.sourceId,
  }),
  () => props.source,
)
</script>
