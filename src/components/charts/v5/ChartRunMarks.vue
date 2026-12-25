<template>
  <svg
    v-if="positions.length > 0"
    class="chart-run-marks"
    aria-hidden="true"
    :style="frameStyle"
    :width="frame.width"
    :height="frame.height"
  >
    <g
      v-for="mark in positions"
      :key="mark.id"
      :transform="`translate(${mark.x} ${frame.plotTop})`"
      data-testid="chart-t0-mark"
    >
      <line :y1="labelAbove ? 0 : 8" :y2="frame.plotHeight" />
      <path :d="labelAbove ? 'M-5 -8L5 -8L0 0Z' : 'M-5 0L5 0L0 8Z'" />
      <text
        v-if="mark.showLabel"
        :x="labelAbove ? 0 : 8"
        :y="labelAbove ? -11 : 10"
        :text-anchor="labelAbove ? 'middle' : 'start'"
      >
        {{ mark.label }}
      </text>
    </g>
  </svg>
</template>

<script setup lang="ts">
/**
 * Marks T0 of runs in a v5 time series chart: a small triangle with a label
 * at the top of the plot and a dotted line. Drawn over the plot, so it is
 * not part of an exported image.
 */
import { computed, ref, shallowRef, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import type { Plot } from '@deltares/fews-web-oc-charts'
import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'

const props = defineProps<{
  plot: Plot | undefined
  /** The element the plot is drawn in */
  host: HTMLElement | null
  marks: ChartRunMark[]
}>()

// Room above the plot for the triangle and the label
const LABEL_HEIGHT = 22

// Of a character of the label, to see whether two labels touch
const CHARACTER_WIDTH = 8
const LABEL_GAP = 4

interface MarkPosition {
  id: string
  label: string
  x: number
  showLabel: boolean
}

const positions = shallowRef<MarkPosition[]>([])
const frame = ref({
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  plotTop: 0,
  plotHeight: 0,
})
const labelAbove = computed(() => frame.value.plotTop >= LABEL_HEIGHT)
const frameStyle = computed(() => ({
  left: `${frame.value.left}px`,
  top: `${frame.value.top}px`,
}))

function update() {
  const plot = props.plot
  const host = props.host
  const scale = plot?.scales.x
  if (!plot || plot.destroyed || !host || !scale || props.marks.length === 0) {
    positions.value = []
    return
  }
  const region = plot.regions.get().plot
  const size = plot.size.get()
  frame.value = {
    left: host.offsetLeft,
    top: host.offsetTop,
    width: size.width,
    height: size.height,
    plotTop: region.y,
    plotHeight: region.height,
  }
  // Where the labels that are shown are; a label that would touch one of
  // them is left out, its line and triangle stay
  const labels: { start: number; end: number }[] = []
  const above = region.y >= LABEL_HEIGHT
  positions.value = props.marks.flatMap((mark) => {
    const x = scale.project(mark.time.getTime() as never)
    if (!Number.isFinite(x) || x < region.x || x > region.x + region.width) {
      return []
    }
    const width = mark.label.length * CHARACTER_WIDTH
    const start = above ? x - width / 2 : x + 8
    const end = start + width
    const showLabel = labels.every(
      (label) => end + LABEL_GAP < label.start || start - LABEL_GAP > label.end,
    )
    if (showLabel) labels.push({ start, end })
    return [
      { id: mark.id, label: mark.label, x: Math.round(x) + 0.5, showLabel },
    ]
  })
}

watch(
  () => props.plot,
  (plot, _previous, onCleanup) => {
    update()
    if (!plot) return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    plot.on('layoutchange', update, { signal: controller.signal })
    plot.on('domainchange', update, { signal: controller.signal })
  },
  { immediate: true },
)
watch([() => props.marks, () => props.host], update, { flush: 'post' })
// The legend above the plot can change height without a change of the plot
useResizeObserver(() => props.host?.parentElement, update)
</script>

<style scoped>
.chart-run-marks {
  position: absolute;
  overflow: hidden;
  pointer-events: none;
  color: var(--ui-on-surface);
}

.chart-run-marks line {
  stroke: currentColor;
  stroke-opacity: 0.7;
  stroke-dasharray: 1.5 3;
}

.chart-run-marks path {
  fill: currentColor;
}

.chart-run-marks text {
  fill: currentColor;
  font-family: var(--font-family);
  font-size: 12.5px;
  font-weight: 600;
}
</style>
