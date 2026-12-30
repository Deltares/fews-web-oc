<template>
  <!-- The text about the chart has these values too -->
  <svg class="highest-labels" aria-hidden="true" data-highest-labels>
    <g v-for="label in labels" :key="label.id" :data-highest-label="label.id">
      <circle
        :cx="label.x"
        :cy="label.y"
        :r="DOT_RADIUS"
        :fill="colors.get(label.id) ?? 'currentColor'"
      />
      <text
        :x="label.x + label.dx"
        :y="label.y + label.dy"
        :font-size="END_LABEL_SIZE"
        :font-weight="FONT_WEIGHT"
        text-anchor="middle"
        dominant-baseline="central"
      >
        {{ label.text }}
      </text>
    </g>
  </svg>
</template>

<script setup lang="ts">
/** The highest forecast values, on top of a plot */
import { END_LABEL_SIZE } from '@/lib/charts/v5/endLabels'
import { DOT_RADIUS } from '@/lib/charts/v5/highestLabels'
import {
  FONT_WEIGHT,
  type HighestLabel,
} from '@/lib/charts/v5/useHighestLabels'

defineProps<{
  labels: HighestLabel[]
  /** Of the lines, by the id of the label */
  colors: Map<string, string>
}>()
</script>

<style scoped>
.highest-labels {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  color: var(--ui-on-surface);
  font-family: var(--font-family);
  pointer-events: none;
}

text {
  fill: currentColor;
}
</style>
