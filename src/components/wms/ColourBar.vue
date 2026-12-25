<template>
  <svg
    class="map__colour-bar"
    role="img"
    :aria-label="label"
    :width="layout.width"
    :height="height"
  >
    <defs>
      <linearGradient :id="gradientId">
        <stop
          v-for="(stop, index) in stops"
          :key="index"
          :offset="stop.offset"
          :stop-color="stop.color"
        />
      </linearGradient>
    </defs>
    <rect
      class="map__colour-bar-fill"
      :x="layout.padStart"
      :y="BAR_TOP"
      :width="layout.barWidth"
      :height="BAR_HEIGHT"
      :fill="`url(#${gradientId})`"
    />
    <text
      v-for="(tick, index) in layout.labels"
      :key="index"
      :x="tick.x"
      :y="BAR_TOP + BAR_HEIGHT + lineHeight / 2"
      text-anchor="middle"
      dominant-baseline="central"
    >
      {{ tick.text }}
    </text>
  </svg>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import type { ColourMap } from '@deltares/fews-wms-requests'
import { colourStops, type ColourBarLayout } from '@/lib/legend/colourBarLayout'

const BAR_TOP = 1
const BAR_HEIGHT = 12

interface Props {
  colourMap: ColourMap
  layout: ColourBarLayout
  lineHeight: number
  /** Accessible name of the bar */
  label: string
}

const props = defineProps<Props>()

const gradientId = useId()
const stops = computed(() => colourStops(props.colourMap).stops)
const height = computed(() => BAR_TOP + BAR_HEIGHT + props.lineHeight + 2)
</script>

<style scoped>
.map__colour-bar {
  display: block;
  fill: currentColor;
  font-size: 0.85em;
}

.map__colour-bar-fill {
  stroke: var(--ui-muted);
  stroke-width: 1px;
}
</style>
