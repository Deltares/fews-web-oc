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
      :y="barTop"
      :width="layout.barWidth"
      :height="BAR_HEIGHT"
      :fill="`url(#${gradientId})`"
    />
    <!-- Two colours, so that it is seen on each colour of the bar -->
    <path
      v-if="markX !== undefined"
      class="map__colour-bar-mark"
      data-testid="scale-mark"
      :d="`M${markX - 5} ${barTop - 8}h10l-5 8z M${markX} ${barTop}v${BAR_HEIGHT}`"
    />
    <text
      v-for="(tick, index) in layout.labels"
      :key="index"
      :x="tick.x"
      :y="barTop + BAR_HEIGHT + lineHeight / 2"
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
import { getBarPosition } from '@/lib/legend/legendInfo'

const BAR_TOP = 1
/** Above the bar, for the mark of a value */
const MARK_HEIGHT = 9
const BAR_HEIGHT = 12

interface Props {
  colourMap: ColourMap
  layout: ColourBarLayout
  lineHeight: number
  /** Accessible name of the bar */
  label: string
  /** A value to point at on the bar */
  mark?: number
  /** Keeps the room for a mark, so that the bar stays where it is */
  hasMarkRoom?: boolean
}

const props = defineProps<Props>()

const gradientId = useId()
const stops = computed(() => colourStops(props.colourMap).stops)
const markX = computed(() => {
  if (props.mark === undefined) return undefined
  const { values } = colourStops(props.colourMap)
  const position = getBarPosition(values, props.mark)
  if (position === undefined) return undefined
  return props.layout.padStart + position * props.layout.barWidth
})
const barTop = computed(() =>
  props.hasMarkRoom || markX.value !== undefined
    ? BAR_TOP + MARK_HEIGHT
    : BAR_TOP,
)
const height = computed(() => barTop.value + BAR_HEIGHT + props.lineHeight + 2)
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

.map__colour-bar-mark {
  fill: var(--ui-on-surface);
  stroke: var(--ui-surface);
  stroke-width: 1px;
}
</style>
