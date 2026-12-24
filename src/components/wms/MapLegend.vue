<template>
  <!-- As wide as the map, to size the legend by it -->
  <div ref="root" class="map-legend" :style="{ bottom: position }">
    <!-- colourbar-container marks what is part of a map screenshot -->
    <figure
      v-if="colourMap.length > 0"
      ref="plate"
      class="map-legend__plate colourbar-container"
      :aria-label="t('wms.mapLegend')"
      :style="plateStyle"
      :tabindex="isScrolling ? 0 : undefined"
      @keydown="onKeydown"
    >
      <figcaption v-if="title" class="map-legend__title">
        {{ title }}
      </figcaption>
      <ColourBar
        v-if="useGradients"
        :colourMap="colourMap"
        :layout="layout"
        :lineHeight="lineHeight"
        :label="barLabel"
      />
      <ColourLegendTable v-else :colourMap="colourMap" />
      <!-- In the label font, to measure the labels -->
      <span ref="probe" class="map-legend__probe" aria-hidden="true">
        0000000000
      </span>
    </figure>
  </div>
  <!-- Measures where the elevation slider is without a legend -->
  <span
    ref="sliderBase"
    class="map-legend__slider-base"
    aria-hidden="true"
    :style="{ bottom: slider?.base }"
  />
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'
import type { ColourMap } from '@deltares/fews-wms-requests'
import ColourBar from '@/components/wms/ColourBar.vue'
import ColourLegendTable from '@/components/wms/ColourLegendTable.vue'
import {
  COLOUR_BAR_MAX_WIDTH,
  COLOUR_BAR_MIN_WIDTH,
  colourStops,
  layoutColourBar,
  minLegendWidth,
} from '@/lib/legend/colourBarLayout'
import {
  maxLegendHeight,
  placeSlider,
  type SliderPlacement,
} from '@/lib/legend/sliderPlacement'
import { textMeasurer } from '@/lib/legend/measureText'

interface Props {
  title: string
  colourMap: ColourMap
  useGradients?: boolean
  /** Height of what covers the bottom of the map, as a CSS length */
  bottom?: string
  /** The elevation slider, and its distance to the bottom as a CSS length */
  slider?: { element?: HTMLElement; base: string }
}

const props = withDefaults(defineProps<Props>(), {
  useGradients: true,
  bottom: '0px',
})

const emit = defineEmits<{
  /** Where the slider goes, nothing when it can stay at its base */
  placeSlider: [placement: SliderPlacement | undefined]
}>()

const { t } = useI18n()

/** Width kept free for the scale bar, which changes while zooming */
const SCALE_RESERVE = 115
const BORDER = 2
/** An open panel does not squeeze the legend */
const MAX_TOP_INSET = 120

const root = ref<HTMLElement>()
const plate = ref<HTMLElement>()
const probe = ref<HTMLElement>()
const { width: mapWidth } = useElementSize(root)
// Follows the font of the density, and of web fonts when they are loaded
const { width: probeWidth, height: probeHeight } = useElementSize(probe)

// The MapLibre controls in the same corner of the map as the scale bar
const controls = shallowRef<HTMLElement>()
onMounted(() => {
  let element = root.value?.parentElement
  while (element && !controls.value) {
    controls.value =
      element.querySelector<HTMLElement>('.maplibregl-ctrl-bottom-right') ??
      undefined
    element = element.parentElement
  }
})
const { width: controlsWidth, height: controlsHeight } =
  useElementSize(controls)

const { width: plateWidth, height: plateHeight } = useElementSize(
  plate,
  undefined,
  { box: 'border-box' },
)
const measure = computed(() =>
  // Measure again when the probe changes size, with another font
  textMeasurer(probeWidth.value ? probe.value : undefined),
)
const lineHeight = computed(() => probeHeight.value || 18)
const values = computed(() => colourStops(props.colourMap).values)

const besideControls = computed(() => {
  if (controlsWidth.value === 0) return mapWidth.value
  return mapWidth.value - Math.max(controlsWidth.value, SCALE_RESERVE) - 3
})
// Above the controls when the narrowest legend does not fit next to them
const isStacked = computed(() => {
  if (mapWidth.value === 0) return false
  const narrowest = props.useGradients
    ? minLegendWidth(values.value, measure.value)
    : COLOUR_BAR_MIN_WIDTH
  return besideControls.value < narrowest + BORDER
})
const available = computed(() => {
  // Not measured yet
  if (mapWidth.value === 0) return Infinity
  return isStacked.value ? mapWidth.value : besideControls.value
})

const layout = computed(() =>
  layoutColourBar(values.value, measure.value, available.value - BORDER),
)

const plateStyle = computed(() => {
  const maxHeight = heightLimit.value && `${heightLimit.value}px`
  if (props.useGradients) {
    return { width: `${layout.value.width + BORDER}px`, maxHeight }
  }
  const width = Math.min(available.value, COLOUR_BAR_MAX_WIDTH + 32)
  return { maxWidth: `${width}px`, maxHeight }
})

const lift = computed(() => (isStacked.value ? controlsHeight.value + 4 : 10))
const position = computed(() => `calc(${props.bottom} + ${lift.value}px)`)

// Where the legend and the slider are on the map
const sliderBase = ref<HTMLElement>()
const sliderValue = computed(
  () =>
    props.slider?.element?.querySelector<HTMLElement>(
      '.elevation-slider__tooltip',
    ) ?? props.slider?.element,
)
const { width: sliderValueWidth } = useElementSize(sliderValue)
const mapElement = shallowRef<HTMLElement>()
onMounted(() => {
  mapElement.value = (root.value?.offsetParent as HTMLElement) ?? undefined
})
const { height: mapHeight } = useElementSize(mapElement)
const heightLimit = ref<number>()
const isScrolling = ref(false)

/** How far the closed value of the slider sticks out, from its right side */
let closedValueReach = 0

// With the value closed: its input is wider and must not move the slider
function sliderLeft(element: HTMLElement): number {
  const { left, right } = element.getBoundingClientRect()
  const value = sliderValue.value!
  if (value.querySelector('.elevation-slider__edit-button')) {
    closedValueReach = right - value.getBoundingClientRect().left
  }
  return Math.min(left, right - closedValueReach)
}

function updateHeights(): void {
  const height = mapHeight.value
  if (!root.value || !plate.value || height === 0) {
    heightLimit.value = undefined
    emit('placeSlider', undefined)
    return
  }
  const legendBottom = height - root.value.offsetTop
  const underSlider =
    !!props.slider?.element &&
    plate.value.getBoundingClientRect().right > sliderLeft(props.slider.element)
  // The controls at the top of the map are drawn over the legend
  const controlsOnTop = mapElement.value?.querySelector<HTMLElement>(
    '.mapcomponent__controls-container',
  )
  heightLimit.value = maxLegendHeight(
    height,
    legendBottom,
    underSlider,
    Math.min(controlsOnTop?.offsetHeight ?? 0, MAX_TOP_INSET),
  )
  isScrolling.value = plate.value.scrollHeight > heightLimit.value
  const legendTop =
    legendBottom +
    Math.min(plate.value.scrollHeight + BORDER, heightLimit.value)
  emit(
    'placeSlider',
    underSlider
      ? placeSlider(height, height - sliderBase.value!.offsetTop, legendTop)
      : undefined,
  )
}

watch(
  [
    mapHeight,
    mapWidth,
    position,
    plateWidth,
    plateHeight,
    probeHeight,
    sliderValueWidth,
    () => props.slider?.element,
    () => props.slider?.base,
  ],
  updateHeights,
  { flush: 'post' },
)
onBeforeUnmount(() => emit('placeSlider', undefined))

// Keys that scroll the legend must not reach the shortcuts of the map
function onKeydown(event: KeyboardEvent): void {
  if (!isScrolling.value) return
  if (/^(Arrow|Page|Home|End| $)/.test(event.key)) event.stopPropagation()
}

// With the values as they are, also when the labels are rounded
const barLabel = computed(
  () => `${props.title}: ${values.value[0]} – ${values.value.at(-1)}`,
)
</script>

<style scoped>
.map-legend {
  position: absolute;
  left: 5px;
  right: 5px;
  height: 0;
  /* Above the map, below the controls and the panels they open (3) */
  z-index: 2;
  pointer-events: none;
}

.map-legend__plate {
  position: absolute;
  bottom: 0;
  left: 0;
  width: max-content;
  max-width: 100%;
  margin: 0;
  overflow: hidden auto;
  overscroll-behavior: contain;
  padding-block: 4px 2px;
  pointer-events: auto;
  color: var(--ui-on-surface);
  background: color-mix(in srgb, var(--ui-surface) 88%, transparent);
  border: var(--ui-border-width) solid var(--ui-border);
  border-radius: var(--ui-radius-container);
  font-size: var(--ui-font-size);
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.map-legend__plate:focus-visible {
  outline: 2px solid var(--ui-ring);
  outline-offset: 1px;
}

.map-legend__title {
  margin: 0 0 2px;
  padding-inline: 8px;
}

.map-legend__plate :deep(.legend-grid) {
  padding: 2px 8px;
}

.map-legend__plate :deep(.box) {
  flex-shrink: 0;
}

.map-legend__plate :deep(.legend-label) {
  min-width: 0;
  font-size: inherit;
}

.map-legend__slider-base {
  position: absolute;
  width: 0;
  height: 0;
  visibility: hidden;
}

.map-legend__probe {
  position: absolute;
  /* In the corner, so it never makes the plate scroll */
  top: 0;
  left: 0;
  visibility: hidden;
  white-space: nowrap;
  font-size: 0.85em;
}
</style>
