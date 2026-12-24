<template>
  <!-- As wide as the map, to size the legend by it -->
  <div ref="root" class="map-legend" :style="{ bottom: position }">
    <!-- colourbar-container marks what is part of a map screenshot -->
    <div
      v-if="colourMap.length > 0"
      ref="plate"
      class="map-legend__plate colourbar-container"
      role="group"
      :aria-label="t('wms.mapLegend')"
      :style="plateStyle"
    >
      <p v-if="title" class="map-legend__title">
        {{ title }}
      </p>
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
    </div>
  </div>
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
} from '@/lib/legend/colourBarLayout'
import { textMeasurer } from '@/lib/legend/measureText'

interface Props {
  title: string
  colourMap: ColourMap
  useGradients?: boolean
  /** Height of what covers the bottom of the map, as a CSS length */
  bottom?: string
}

const props = withDefaults(defineProps<Props>(), {
  useGradients: true,
  bottom: '0px',
})

const emit = defineEmits<{
  /**
   * Height of the legend above `bottom` when it reaches under what is on the
   * right of the map, such as the elevation slider, otherwise 0
   */
  reach: [height: number]
}>()

const { t } = useI18n()

/** Width kept free for the scale bar, which changes while zooming */
const SCALE_RESERVE = 115
const BORDER = 2
/** Width of the elevation slider with its value, on the right of the map */
const SLIDER_SPACE = 125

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
    ? layoutColourBar(values.value, measure.value, 0).width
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
  if (props.useGradients) return { width: `${layout.value.width + BORDER}px` }
  const width = Math.min(available.value, COLOUR_BAR_MAX_WIDTH + 32)
  return { maxWidth: `${width}px` }
})

const lift = computed(() => (isStacked.value ? controlsHeight.value + 4 : 10))
const position = computed(() => `calc(${props.bottom} + ${lift.value}px)`)

const reach = computed(() => {
  const right = plateWidth.value + 5
  if (plateHeight.value === 0 || right <= mapWidth.value + 10 - SLIDER_SPACE) {
    return 0
  }
  // With room for the value of the slider, which sticks out below its track
  return Math.ceil(lift.value + plateHeight.value + 24)
})
watch(reach, (height) => emit('reach', height), { immediate: true })
onBeforeUnmount(() => emit('reach', 0))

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
  z-index: 1000;
  pointer-events: none;
}

.map-legend__plate {
  position: absolute;
  bottom: 0;
  left: 0;
  width: max-content;
  max-width: 100%;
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

.map-legend__probe {
  position: absolute;
  visibility: hidden;
  white-space: nowrap;
  font-size: 0.85em;
}
</style>
