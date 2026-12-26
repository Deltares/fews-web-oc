<template>
  <div class="tw:flex" :style="{ height }">
    <!-- Stretched to the slider, ignoring the aspect ratio of the view box -->
    <svg
      ref="chart"
      class="tw:size-full"
      :viewBox="`0 0 ${viewboxWidth} ${viewboxHeight}`"
      preserveAspectRatio="none"
      shape-rendering="crispEdges"
      role="img"
      focusable="false"
      :aria-label="describe(selectedIndex)"
      @pointermove="onPointerMove"
      @pointerleave="pointedIndex = undefined"
    >
      <title>{{ describe(pointedIndex ?? selectedIndex) }}</title>
      <!-- Not rendered again while the pointer moves over the strip -->
      <g v-memo="[blocks]">
        <rect
          v-for="(block, index) in blocks"
          :key="index"
          v-bind="block"
          :height="viewboxHeight"
        />
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import * as d3 from 'd3'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { TimeSeriesData } from '@/lib/timeseries/types/SeriesData'

import { formatShortTime } from '@/lib/time/dataInfo'
import { hasOtherLabelScale } from '@/lib/legend/legendInfo'
import { ColourScale } from '@/stores/colourScales'
import { useCurrentTime } from '@/services/useCurrentTime'

interface Props {
  values: TimeSeriesData[]
  colourScale: ColourScale | null
  height?: string
  selectedDate?: Date
  /** The layer has ensemble members: the values are of all of them */
  allMembers?: boolean
}
const props = withDefaults(defineProps<Props>(), { height: '5px' })

const chart = useTemplateRef<SVGSVGElement>('chart')

const { t, locale } = useI18n()
const currentTime = useCurrentTime()

const selectedIndex = computed(() => {
  const time = props.selectedDate?.getTime()
  return props.values.findIndex(({ x }) => x.getTime() === time)
})
const pointedIndex = ref<number>()

// The blocks are centred on the slider positions
function onPointerMove(event: PointerEvent): void {
  const { left, width } = chart.value!.getBoundingClientRect()
  const fraction = (event.clientX - left) / width
  pointedIndex.value = Math.round(fraction * (props.values.length - 1))
}

/** What the colour at a time stands for */
function describe(index: number): string {
  const name = props.allMembers
    ? t('timeControl.highestValueAllMembers')
    : t('timeControl.highestValue')
  const entry = props.values[index]
  if (!entry) return name
  const time = formatShortTime(entry.x, currentTime.value, locale.value)
  // A number would not compare with the labels of the legend
  if (hasOtherLabelScale(props.colourScale?.colourMap ?? [])) {
    return t('timeControl.highestValueTime', { name, time })
  }
  const unit = props.colourScale?.unit
  const value =
    entry.y === null
      ? t('timeControl.noValue')
      : [Number(entry.y.toPrecision(3)), unit].filter(Boolean).join(' ')
  return t('timeControl.highestValueAt', { name, time, value })
}

const viewboxWidth = 100
const viewboxHeight = 10

/** A coloured block for each value, its centre at the slider position */
const blocks = computed(() => {
  // There are no colours without a colour scale
  if (!props.colourScale) return []
  // Nor while the colours are still of another range than the picture
  const { legendRange, requestRange } = props.colourScale
  if (legendRange !== requestRange) return []

  // Create colour scale based on the current WMS colour map.
  const domain = props.colourScale.colourMap.map((entry) => entry.lowerValue)
  const range = props.colourScale.colourMap.map((entry) => entry.color)
  const scale = props.colourScale.useGradients
    ? d3.scaleLinear<string>().domain(domain).range(range).clamp(true)
    : d3.scaleThreshold<number, string>().domain(domain.slice(1)).range(range)

  // The centres align with the slider positions, so the first and last block
  // are half as wide
  const last = props.values.length - 1
  const blockWidth = viewboxWidth / Math.max(last, 1)
  return props.values.map(({ y }, index) => ({
    x: index === 0 ? 0 : index * blockWidth - blockWidth / 2,
    width: index === 0 || index === last ? blockWidth / 2 : blockWidth,
    fill: y === null ? 'rgb(0, 0, 0, 0)' : scale(y),
  }))
})
</script>
