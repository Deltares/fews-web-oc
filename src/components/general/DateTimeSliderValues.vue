<template>
  <div
    ref="container"
    class="tw:flex"
    role="img"
    :aria-label="describe(selectedIndex)"
    :title="describe(pointedIndex ?? selectedIndex)"
    :style="{ height }"
    @pointermove="onPointerMove"
    @pointerleave="pointedIndex = undefined"
  ></div>
</template>

<script setup lang="ts">
import * as d3 from 'd3'
import { computed, onMounted, ref, useTemplateRef, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

import { TimeSeriesData } from '@/lib/timeseries/types/SeriesData'

import { formatShortTime } from '@/lib/time/dataInfo'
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

const container = useTemplateRef<HTMLDivElement>('container')

const { t, locale } = useI18n()
const currentTime = useCurrentTime()

const selectedIndex = computed(() => {
  const time = props.selectedDate?.getTime()
  return props.values.findIndex(({ x }) => x.getTime() === time)
})
const pointedIndex = ref<number>()

// The blocks are centred on the slider positions
function onPointerMove(event: PointerEvent): void {
  const { left, width } = container.value!.getBoundingClientRect()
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
  const unit = props.colourScale?.unit
  const value =
    entry.y === null
      ? t('timeControl.noValue')
      : [Number(entry.y.toPrecision(3)), unit].filter(Boolean).join(' ')
  return t('timeControl.highestValueAt', { name, time, value })
}

const viewboxWidth = 100
const viewboxHeight = 10
let svg: d3.Selection<SVGSVGElement, undefined, null, undefined> | null = null

onMounted(() => {
  if (!container.value) throw new Error('Container does not exist.')

  // We set the viewbox width and height to arbitrary values, then stretch the
  // SVG to the appropriate size, ignoring its aspect ratio.
  svg = d3
    .create('svg')
    .attr('viewBox', `0 0 ${viewboxWidth} ${viewboxHeight}`)
    .attr('preserveAspectRatio', 'none')
    .attr('shape-rendering', 'crispEdges')
    .style('width', '100%')
    .style('height', '100%')

    // Named by the element around it
    .attr('aria-hidden', 'true')
    .attr('focusable', 'false')

  container.value.replaceChildren(svg.node()!)

  // Only set the watcher after we have created the SVG.
  watchEffect(updateSliderValues)
})

interface SliderEvent {
  index: number
  value: number | null
}

function updateSliderValues(): void {
  if (!svg) throw new Error('SVG element has not been created.')

  // We cannot create the coloured blocks without a colour scale. Once it is
  // defined, this should execute again.
  if (!props.colourScale) return

  // Create colour scale based on the current WMS colour map.
  const domain = props.colourScale.colourMap.map((entry) => entry.lowerValue)
  const range = props.colourScale.colourMap.map((entry) => entry.color)
  const scale = props.colourScale.useGradients
    ? d3.scaleLinear<string>().domain(domain).range(range).clamp(true)
    : d3.scaleThreshold<number, string>().domain(domain.slice(1)).range(range)

  // We want the centres of the coloured blocks to align with the slider
  // positions, so we need to start and end with half a block width.
  const numValues = props.values.length
  const blockWidth = viewboxWidth / (numValues - 1)
  const widthFunc = (data: SliderEvent) => {
    const isEdge = data.index === 0 || data.index === numValues - 1
    return isEdge ? blockWidth / 2 : blockWidth
  }
  const xFunc = (data: SliderEvent) => {
    const isStart = data.index === 0
    return isStart ? 0 : data.index * blockWidth - blockWidth / 2
  }
  const colourFunc = (data: SliderEvent) => {
    if (data.value === null) return 'rgb(0, 0, 0, 0)'
    return scale(data.value)
  }

  // Create a <rect> element for each data point that should align nicely with
  // the centres of the slider positions.
  const eventData: SliderEvent[] = props.values.map((event, index) => ({
    index,
    value: event.y,
  }))
  svg
    .selectAll('rect')
    .data(eventData)
    .join('rect')
    .attr('x', xFunc)
    .attr('width', widthFunc)
    .attr('height', viewboxHeight)
    .attr('fill', colourFunc)
}
</script>
