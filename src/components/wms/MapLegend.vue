<template>
  <!-- As wide as the map, to size the legend by it -->
  <div
    ref="root"
    class="map-legend"
    :style="{ bottom: position }"
    @focusin="onFocusin"
    @focusout="onFocusout"
  >
    <!-- colourbar-container marks what is part of a map screenshot -->
    <figure
      v-if="hasColourPart || hasKey || hasReadout || run"
      ref="plate"
      class="map-legend__plate colourbar-container"
      :class="{
        'map-legend__plate--cramped': isCramped || isShort,
        'map-legend__plate--reading': hasReadout && isScrolling,
        'map-legend__plate--run-below': isRunBelow,
        'map-legend__plate--run-before-colours': isRunBeforeColours,
        'map-legend__plate--scale-first': isScaleFirst,
      }"
      :aria-label="t('wms.mapLegend')"
      :style="plateStyle"
      :tabindex="isScrolling ? 0 : undefined"
      @keydown="onKeydown"
    >
      <!-- On top, so that a picture of the map has it too. With little room it
           goes below: left out while the map says it at its top, after all
           else while the toolbar says it, and else after the levels -->
      <div
        v-if="run && !(isRunLineLeftOut && !runNote)"
        ref="runPart"
        class="map-legend__run"
        :class="{
          'map-legend__run--above': isRunOnTop && hasMoreThanRun,
          'map-legend__part--next': isRunBelow && hasMoreThanRun,
        }"
        data-testid="legend-run"
      >
        <p v-if="!isRunLineLeftOut" class="map-legend__run-line">
          {{ run.prefix
          }}<NoticeFlag
            v-if="run.flag"
            :word="run.flag"
            :isWarning="run.isWarning"
          />{{ run.text }}
        </p>
        <p v-if="runNote" class="map-legend__run-note">{{ runNote }}</p>
      </div>
      <!-- First, so that it is in view when the legend scrolls -->
      <div
        v-if="hasReadout"
        ref="readout"
        class="map-legend__readout"
        :style="{ minHeight: heldHeight && `${heldHeight}px` }"
      >
        <slot name="readout" />
      </div>
      <ThresholdKey
        v-if="hasKey"
        ref="keyPart"
        :class="{ 'map-legend__part--next': hasReadout }"
        v-model:selected="selectedLevels"
        :levels="levels"
        :canSelect="canSelectLevels"
        :hiddenKinds="hiddenKinds"
        :isFolded="isKeyFolded"
        :hasNames="isLow"
        :isPicture="isPicture"
        :maxWidth="keyWidth"
        :maxListHeight="keyListHeight"
        @fold="onFold"
        @measured="keyRow = $event"
      />
      <div
        v-if="hasColourPart"
        ref="colours"
        class="map-legend__colours"
        data-legend-part
        :class="{
          'map-legend__part--next': hasKey || hasReadout || isRunBeforeColours,
        }"
        :style="coloursStyle"
      >
        <figcaption
          v-if="heading"
          class="map-legend__heading"
          :title="headingLine"
        >
          <!-- The separator stays with the name, also when the rest is on a
               second line -->
          <span v-if="heading.quantity" class="map-legend__name">
            <span class="map-legend__quantity">{{ heading.quantity }}</span>
            <span
              v-if="heading.period || heading.unit"
              class="map-legend__separator"
              >{{ ' · ' }}</span
            >
          </span>
          <span class="map-legend__details">
            <span>{{ beforeUnit }}</span>
            <span class="map-legend__unit">{{ heading.unit }}</span>
          </span>
        </figcaption>
        <component
          :is="heading ? 'div' : 'figcaption'"
          v-if="title || shownAge"
          class="map-legend__title"
          :class="{
            'map-legend__title--below': heading,
            'map-legend__title--extra': heading && !shownAge,
          }"
        >
          {{ title }}
          <span
            v-if="shownAge"
            class="map-legend__age"
            :class="{ 'map-legend__age--below': !isAgeBeside }"
            >{{ title && isAgeBeside ? `· ${shownAge}` : shownAge }}</span
          >
        </component>
        <p v-if="caption" class="map-legend__caption">{{ caption }}</p>
        <div v-if="pending === 'failed'" class="map-legend__failed">
          <UiIcon
            name="mdi-alert-circle-outline"
            size="sm"
            class="tw:text-(--ui-error)"
          />
          <output>{{ t('wms.legendFailed') }}</output>
          <UiButton size="sm" variant="outlined" @click="emit('retry')">{{
            t('mapStatus.retry')
          }}</UiButton>
        </div>
        <!-- Unseen while loading, so that the legend keeps its size -->
        <div
          v-else-if="hasColours"
          class="map-legend__scale"
          :class="{ 'map-legend__scale--loading': pending === 'loading' }"
        >
          <ColourBar
            v-if="useGradients"
            :colourMap="colourMap"
            :layout="layout"
            :lineHeight="lineHeight"
            :label="barLabel"
            :mark="mark"
            :hasMarkRoom="hasReadout"
          />
          <ColourLegendTable v-else :colourMap="colourMap" :mark="mark" />
          <ul v-if="swatches.length" class="map-legend__swatches">
            <li v-for="swatch in swatches" :key="swatch.label">
              <span
                class="map-legend__swatch"
                aria-hidden="true"
                :style="{ backgroundColor: swatch.color }"
              />
              {{ swatch.label }}
            </li>
          </ul>
          <div v-if="note" class="map-legend__note">{{ note }}</div>
        </div>
      </div>
      <!-- In the label font, to measure the labels -->
      <span ref="probe" class="map-legend__probe" aria-hidden="true">
        0000000000
      </span>
    </figure>
  </div>
</template>

<script setup lang="ts">
/**
 * The one legend of the map, on one plate: the threshold levels that explain
 * the icons, and the colours of the grid layer. Each part is only there when it
 * has something to explain.
 */
import type { LegendRoom } from '@/lib/map/legendRoom'
import {
  computed,
  onBeforeUnmount,
  type ComponentPublicInstance,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize, useStorage } from '@vueuse/core'
import type { ColourMap } from '@deltares/fews-wms-requests'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import NoticeFlag from '@/components/general/NoticeFlag.vue'
import type { DataText } from '@/lib/runs/noticeText'
import ColourBar from '@/components/wms/ColourBar.vue'
import ThresholdKey from '@/components/wms/ThresholdKey.vue'
import ColourLegendTable from '@/components/wms/ColourLegendTable.vue'
import {
  COLOUR_BAR_MAX_WIDTH,
  COLOUR_BAR_MIN_WIDTH,
  colourStops,
  layoutColourBar,
  minLegendWidth,
} from '@/lib/legend/colourBarLayout'
import { ABOVE_LEGEND, maxLegendHeight } from '@/lib/legend/sliderPlacement'
import { useMapFocusReturn } from '@/services/useMapFocusReturn'
import { textMeasurer } from '@/lib/legend/measureText'
import {
  headingText,
  type LegendHeading,
  type LegendSwatch,
} from '@/lib/legend/legendInfo'
import {
  isKeyFolded as isFoldedFor,
  type KeyChoice,
} from '@/lib/legend/keyLayout'
import type { ThresholdKeyLevel } from '@/lib/thresholds/thresholdKey'

interface Props {
  /** The configured title of the colour scale */
  title?: string
  /** What the colours are of: quantity, period and unit */
  heading?: LegendHeading
  /** The colours that are not in the list: no data, outside the scale */
  swatches?: LegendSwatch[]
  /** The slot `readout` has the value at a point */
  hasReadout?: boolean
  /** Its text is still to come */
  isReadoutPending?: boolean
  /** The layer and the point that it is of */
  readoutSubject?: string
  /** That value, when it is on the colour scale */
  mark?: number
  /** What the colours do not show at this time */
  note?: string
  /** How old the data is, for a map that says it nowhere else */
  age?: string
  /** That the map does not show the current run */
  run?: DataText
  /** What does not go along with that run */
  runNote?: string
  /** The top of the map says the same as `run` */
  runSaidAbove?: boolean
  /** The toolbar of the map can warn of the run in its select */
  hasRunSelect?: boolean
  /** The colours are not yet, or could not be, those of the picture */
  pending?: 'loading' | 'failed'
  /** What else the layer draws, such as lines that move */
  caption?: string
  colourMap?: ColourMap
  /** The threshold levels that are crossed on the map, highest first */
  levels?: ThresholdKeyLevel[]
  /** Whether the levels are buttons for the level filter */
  canSelectLevels?: boolean
  /** The kinds of locations that are switched off */
  hiddenKinds?: string[]
  /** A map to take a picture of: the levels are never folded */
  isPicture?: boolean
  useGradients?: boolean
  /** Height of what covers the bottom of the map, as a CSS length */
  bottom?: string
  /**
   * The elevation slider, its distance to the right side of the map, and how
   * far it has to come from that side when this legend leaves it room
   */
  slider?: { element?: HTMLElement; right?: number; reach?: number }
  /** In a low window: with less space around its parts, the levels as a line */
  isLow?: boolean
  /** The time slider can leave room at its start for the legend */
  canBeBesideSlider?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  heading: undefined,
  swatches: () => [],
  readoutSubject: undefined,
  mark: undefined,
  note: '',
  age: '',
  run: undefined,
  runNote: '',
  caption: undefined,
  pending: undefined,
  colourMap: () => [],
  levels: () => [],
  hiddenKinds: () => [],
  useGradients: true,
  bottom: '0px',
})
const selectedLevels = defineModel<string[]>('selectedLevels', {
  default: () => [],
})

const emit = defineEmits<{
  retry: []
  /** Where the legend is without the run, nothing without a legend */
  room: [room: LegendRoom | undefined]
  /** Where the time slider can start, nothing when it is below the legend */
  sliderStart: [start: number | undefined]
}>()

const { t } = useI18n()
const { onFocusin, onFocusout } = useMapFocusReturn()

/** Width kept free for the scale bar, which changes while zooming */
const SCALE_RESERVE = 115
const BORDER = 2
/** The first line is in the font of the plate, the measured labels smaller */
const HEADING_FONT_SCALE = 1.25
/** With less, the legend is above the slider: a few levels and a short scale */
const MIN_WIDTH_BESIDE = 240
/** An open panel does not squeeze the legend */
const MAX_TOP_INSET = 120

const hasColours = computed(() => props.colourMap.length > 0)
/** The first colours can fail to load as well */
const hasColourPart = computed(() => hasColours.value || !!props.pending)
const hasKey = computed(() => props.levels.length > 0)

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
const narrowest = computed(
  () =>
    BORDER +
    (props.useGradients && hasColours.value
      ? minLegendWidth(values.value, measure.value)
      : COLOUR_BAR_MIN_WIDTH),
)

// In a low window, where a legend above the slider covers most of the map
/** For the buttons and the date of the slider, in rem as they are of text */
const MIN_SLIDER_WIDTH = 21.5
const SLIDER_GAP = 5
const besideSlider = computed(() => {
  // Read again when the probe changes size, as with other text
  const rem = probeWidth.value
    ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
    : 16
  return mapWidth.value - MIN_SLIDER_WIDTH * rem - SLIDER_GAP
})
/** Not by the width that the legend has now, or it would come and go */
const isBesideSlider = computed(
  () =>
    !!props.canBeBesideSlider &&
    mapWidth.value > 0 &&
    besideSlider.value >= Math.max(narrowest.value, MIN_WIDTH_BESIDE),
)
const sliderStart = computed(() =>
  isBesideSlider.value && plateWidth.value > 0
    ? Math.ceil(plateWidth.value) + 2 * SLIDER_GAP
    : undefined,
)
watch(sliderStart, (start) => emit('sliderStart', start), { flush: 'post' })
onBeforeUnmount(() => emit('sliderStart', undefined))

// Above the controls when the narrowest legend does not fit next to them
const isStacked = computed(() => {
  if (mapWidth.value === 0 || isBesideSlider.value) return false
  return besideControls.value < narrowest.value
})
const available = computed(() => {
  // Not measured yet
  if (mapWidth.value === 0) return Infinity
  if (isBesideSlider.value) return besideSlider.value
  const width = isStacked.value ? mapWidth.value : besideControls.value
  if (!isBesideDepths.value) return width
  return Math.min(width, Math.max(narrowest.value, besideDepths.value))
})

const layout = computed(() =>
  layoutColourBar(values.value, measure.value, available.value - BORDER),
)

/** Of the legend, and of the line of levels, which is low */
const MAX_WIDTH = COLOUR_BAR_MAX_WIDTH + 32
const MAX_LINE_WIDTH = 360

const headingLine = computed(() =>
  props.heading ? headingText(props.heading) : '',
)
const titleAgeWidth = (texts: (string | undefined)[]) =>
  Math.ceil(measure.value(texts.filter(Boolean).join(' · '))) + 16
const ageLineWidth = computed(() =>
  props.age ? titleAgeWidth([props.title, props.age]) : 0,
)
/** On a low map, see `isCramped` */
const CRAMPED = 'map-legend__plate--cramped'
/** Room for the icon in front of the run */
const ICON_WIDTH = 24
const runWidth = computed(() => {
  const { flag = '', text = '' } = props.run ?? {}
  const widths = [flag + text, props.runNote].map((line) =>
    line ? Math.ceil(measure.value(line) * HEADING_FONT_SCALE) + 16 : 0,
  )
  return widths[0] ? Math.max(widths[0] + ICON_WIDTH, widths[1]) : 0
})
/** The period, with what separates it from the unit */
const beforeUnit = computed(() => {
  const { period, unit } = props.heading ?? {}
  return period && unit ? `${period} · ` : (period ?? '')
})
/** The gradient legend is as wide as its bar, or its texts when longer */
const coloursWidth = computed(() => {
  const headingWidth = headingLine.value
    ? Math.ceil(measure.value(headingLine.value) * HEADING_FONT_SCALE) + 16
    : 0
  return Math.max(
    layout.value.width,
    Math.min(
      Math.max(headingWidth, ageLineWidth.value, runWidth.value),
      available.value - BORDER,
      MAX_WIDTH,
    ),
  )
})

const ageRoom = computed(() =>
  Math.min(
    props.useGradients ? coloursWidth.value : available.value - BORDER,
    MAX_WIDTH,
  ),
)
/**
 * The age is at the end of the line of the title, or on a line of its own when
 * both do not fit on one: the slider has left it to the legend, so it is shown
 * nowhere else
 */
const isAgeBeside = computed(() => ageLineWidth.value <= ageRoom.value)
const shownAge = computed(() =>
  props.age && titleAgeWidth([props.age]) <= ageRoom.value ? props.age : '',
)

const plateStyle = computed(() => {
  const limit = heightLimit.value
  const maxHeight =
    limit && `${Math.min(limit, roomBelowRun.value ?? Infinity)}px`
  if (props.useGradients && !hasKey.value && hasColourPart.value) {
    return { width: `${coloursWidth.value + BORDER}px`, maxHeight }
  }
  const width = hasKey.value
    ? available.value
    : Math.min(available.value, MAX_WIDTH)
  return { maxWidth: `${width}px`, maxHeight }
})
/** The levels on the same plate do not change the colours */
const coloursStyle = computed(() =>
  props.useGradients
    ? { width: `${coloursWidth.value}px` }
    : { maxWidth: `${Math.min(available.value, MAX_WIDTH) - BORDER}px` },
)

const lift = computed(() => (isStacked.value ? controlsHeight.value + 4 : 10))
const position = computed(() =>
  isBesideSlider.value
    ? `${SLIDER_GAP}px`
    : `calc(${props.bottom} + ${lift.value}px)`,
)

// Where the legend and the slider are on the map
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

// In a dashboard panel the bar with the controls is above the map, but in the
// same element. There it has no controls that are over the map
const header = shallowRef<HTMLElement>()
onMounted(() => {
  header.value =
    mapElement.value?.querySelector<HTMLElement>('.spatial-map-header') ??
    undefined
})
const { height: headerHeight } = useElementSize(header, undefined, {
  box: 'border-box',
})

const heightLimit = ref<number>()
const isScrolling = ref(false)

// On a low map the status line can come down to the legend. It then closes up,
// and leaves out the configured title of the scale below the line that says
// what the colours are of
const isCramped = ref(false)
/** As the legend is when it has its room */
let fullHeight = 0
const statusPlate = shallowRef<HTMLElement>()
onMounted(() => {
  statusPlate.value =
    mapElement.value?.querySelector<HTMLElement>(
      '[data-testid="map-status-stack"]',
    ) ?? undefined
})
const { width: statusWidth, height: statusHeight } = useElementSize(
  statusPlate,
  undefined,
  { box: 'border-box' },
)
// The notice moves down when the controls take another line
const controlsAtTop = shallowRef<HTMLElement>()
onMounted(() => {
  controlsAtTop.value =
    mapElement.value?.querySelector<HTMLElement>(
      '.mapcomponent__controls-container',
    ) ?? undefined
})
const { height: controlsOnTopHeight } = useElementSize(
  controlsAtTop,
  undefined,
  { box: 'border-box' },
)

function updateCramped(): void {
  if (props.isLow) {
    isCramped.value = true
    return
  }
  const status = statusPlate.value?.getBoundingClientRect()
  if (!status?.height || !plate.value) {
    isCramped.value = false
    return
  }
  const { bottom, left, right, height } = plate.value.getBoundingClientRect()
  if (!isCramped.value) fullHeight = height
  // As it would be with its room, or it would come and go
  isCramped.value =
    status.bottom > bottom - fullHeight &&
    status.left < right &&
    status.right > left
}

// The threshold levels: as a list or, with little room, as one line

const colours = ref<HTMLElement>()
const { height: coloursHeight } = useElementSize(colours, undefined, {
  box: 'border-box',
})
const keyPart = ref<ComponentPublicInstance>()
const { height: keyPartHeight } = useElementSize(keyPart, undefined, {
  box: 'border-box',
})
const readout = ref<HTMLElement>()
const { height: readoutHeight } = useElementSize(readout, undefined, {
  box: 'border-box',
})
watch(
  () => props.hasReadout,
  () => plate.value?.scrollTo({ top: 0 }),
  { flush: 'post' },
)
// Until the next answer the readout keeps the height of the last one, as the
// texts in between are shorter. Before the update, so with the last answer
const heldHeight = ref<number>()
watch(
  [() => props.isReadoutPending, () => props.readoutSubject, mapWidth],
  ([isPending, ...place], [wasPending, ...formerPlace]) => {
    const isElsewhere = place.some((part, i) => part !== formerPlace[i])
    if (!isPending || isElsewhere) heldHeight.value = undefined
    else if (!wasPending) {
      heldHeight.value = readout.value?.getBoundingClientRect().height
    }
  },
)
const runPart = ref<HTMLElement>()
const { height: runHeight } = useElementSize(runPart, undefined, {
  box: 'border-box',
})
const coloursAndReadoutHeight = computed(
  () =>
    (hasColourPart.value ? coloursHeight.value : 0) +
    (props.hasReadout ? readoutHeight.value : 0),
)
/** Of all but the run, as the legend is */
const contentHeight = ref<number>()
const crampedColoursHeight = ref<number>()
const hasMoreThanRun = computed(
  () => hasKey.value || props.hasReadout || hasColourPart.value,
)
/** All but the levels */
const otherHeight = computed(
  () =>
    (isRunOnTop.value ? runHeight.value : 0) + coloursAndReadoutHeight.value,
)
const keyRow = ref(0)
/** The padding of the plate and of the levels, and the lines */
const PLATE_EDGE = 16
const keyHeading = computed(() => keyRow.value + PLATE_EDGE)
/** For the rest of the session */
const keyChoice = useStorage<KeyChoice>(
  'weboc-map-threshold-key-v1.0.0',
  '',
  sessionStorage,
  { writeDefaults: false },
)
/** The least of the unfolded key: its heading with the button, and a level */
const listLeast = computed(() =>
  hasKey.value ? keyHeading.value + keyRow.value + PLATE_EDGE / 2 : 0,
)
const besideDepths = computed(
  () => mapWidth.value + SLIDER_GAP - (props.slider?.reach ?? 0) - 4,
)
/**
 * On a low map the levels have no room below that slider, but next to it. Also
 * while they are folded, as that depends on the width that this gives
 */
const isBesideDepths = computed(
  () =>
    !!props.slider?.element &&
    !!props.slider.reach &&
    legendRoom.value > 0 &&
    legendRoom.value - ABOVE_LEGEND < listLeast.value,
)
/** Asked for on this map, so also shown when there is little room */
const isUnfoldedHere = ref(false)

const legendRoom = ref(0)
/**
 * In a dashboard panel without room for the levels and all of the colours. The
 * configured title is left out then, so that the unit and the scale are in view
 * together. Not by how high the legend is now, or it would come and go
 */
const COLOUR_LINES = 4
const isShort = computed(
  () =>
    headerHeight.value > 0 &&
    hasKey.value &&
    legendRoom.value > 0 &&
    legendRoom.value < keyHeading.value + COLOUR_LINES * lineHeight.value,
)
/** Whether the key is one line, with so much else in the legend */
function isFoldedWith(legendHeight: number): boolean {
  return isFoldedFor(
    {
      mapWidth: mapWidth.value,
      mapHeight: mapHeight.value,
      height: legendRoom.value,
      legendHeight,
      heading: keyHeading.value,
      row: keyRow.value,
      levels: props.levels.length,
      isLow: props.isLow,
    },
    keyChoice.value,
  )
}
const isKeyFolded = computed(() => {
  if (props.isPicture || isUnfoldedHere.value) return false
  // The run never folds the key, or the map could not tell its size
  if (!props.run) return isFoldedWith(coloursAndReadoutHeight.value)
  const colours = crampedColoursHeight.value ?? coloursHeight.value
  const readout = props.hasReadout ? readoutHeight.value : 0
  return isFoldedWith(colours + readout)
})

// A run line must not push the levels or the colours out of view

/** As high as the run line is with its note */
const runEstimate = computed(() => {
  const width = Math.min(coloursWidth.value, MAX_WIDTH) || MAX_WIDTH
  const lines = Math.ceil(runWidth.value / width) + (props.runNote ? 1 : 0)
  return lines * lineHeight.value * 1.25 + PLATE_EDGE / 2
})
/** Down to the run at the top of the map, when that is over the legend */
const roomBelowRun = ref<number>()
const isRunBelow = computed(() => {
  if (!props.run || props.isPicture) return false
  if (heightLimit.value === undefined) return false
  const room = Math.min(heightLimit.value, roomBelowRun.value ?? Infinity)
  return (contentHeight.value ?? 0) + runEstimate.value > room
})
const isRunOnTop = computed(() => !!props.run && !isRunBelow.value)
const isRunLineLeftOut = computed(() => isRunBelow.value && props.runSaidAbove)
/** Where nothing else warns, the run stays in view before the colours */
const isRunBeforeColours = computed(
  () => isRunBelow.value && !props.runSaidAbove && !props.hasRunSelect,
)
const keyWidth = computed(() => {
  // The names of the levels come before a wide slider
  if (props.isLow && isKeyFolded.value) return available.value - BORDER
  const most = isKeyFolded.value ? MAX_LINE_WIDTH : MAX_WIDTH
  return Math.min(available.value, most) - BORDER
})
// Where the select in the toolbar warns of the run, the legend has the room of
// a legend without that warning. Where that room is not enough for the levels
// and all of the colours, the scale comes before what says what it is of, so
// that both are in view. Its order does not change what is measured here
const isScaleFirst = computed(() => {
  if (!props.run || props.runSaidAbove || !props.hasRunSelect) return false
  if (props.isPicture || !hasKey.value) return false
  return (
    keyPartHeight.value + coloursHeight.value + BORDER >
    (heightLimit.value ?? Infinity)
  )
})
/** At least one level; when that does not fit the whole legend scrolls */
const keyListHeight = computed(() => {
  const room =
    (heightLimit.value ?? Infinity) - otherHeight.value - keyHeading.value
  return Math.max(keyRow.value, room)
})

function onFold(isFolded: boolean): void {
  keyChoice.value = isFolded ? 'folded' : 'unfolded'
  isUnfoldedHere.value = !isFolded
}
// On a map of another size the choice only holds when there is room for it
watch([mapWidth, mapHeight], () => (isUnfoldedHere.value = false))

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

/** The slider has to be below the buttons in its corner too */
function buttonsInset(): number {
  const buttons = mapElement.value?.querySelector('.maplibregl-ctrl-top-right')
  if (!buttons) return 0
  const { bottom } = buttons.getBoundingClientRect()
  const top = mapElement.value!.getBoundingClientRect().top
  return Math.min(bottom - top, MAX_TOP_INSET)
}

/** Where the run at the top of the map ends, when it is over the legend */
function getRoomBelowRun(legendBottom: number): number | undefined {
  if (!props.runSaidAbove || !plate.value) return undefined
  const run = mapElement.value?.querySelector<HTMLElement>(
    '[data-testid="map-run"]',
  )
  if (!run) return undefined
  const { left, right, bottom } = run.getBoundingClientRect()
  const legend = plate.value.getBoundingClientRect()
  if (left >= legend.right || right <= legend.left) return undefined
  const top = bottom - mapElement.value!.getBoundingClientRect().top
  return mapHeight.value - legendBottom - top - PLATE_EDGE / 2
}

/**
 * The least that the legend needs without the run, as on a low map with the
 * status of the map coming down to it. The plate is changed and put back
 * before it is drawn: what is found does not depend on what the map says of
 * the run, or the two would keep changing each other
 */
function measureWithoutRun(): number {
  const element = plate.value!
  const { scrollTop, classList } = element
  const wasCramped = classList.contains(CRAMPED)
  classList.add(CRAMPED)
  if (runPart.value) runPart.value.style.display = 'none'
  const height = element.scrollHeight
  crampedColoursHeight.value = colours.value?.offsetHeight ?? 0
  if (!wasCramped) classList.remove(CRAMPED)
  if (runPart.value) runPart.value.style.display = ''
  element.scrollTop = scrollTop
  return height + BORDER
}

let room: LegendRoom | undefined
/** Tells the map where the legend is without the run, when that has changed */
function updateRoom(limit: number): void {
  if (!props.run) return
  contentHeight.value =
    plate.value!.scrollHeight - (runPart.value?.offsetHeight ?? 0) + BORDER
  const needed = Math.min(measureWithoutRun(), limit)
  const map = mapElement.value
  if (!map) return
  const mapRect = map.getBoundingClientRect()
  const rect = plate.value!.getBoundingClientRect()
  const bottom = Math.round(rect.bottom - mapRect.top)
  const next = {
    map,
    left: Math.round(rect.left - mapRect.left),
    right: Math.round(rect.right - mapRect.left),
    top: bottom - Math.ceil(needed),
    bottom,
  }
  const sides = ['left', 'right', 'top', 'bottom'] as const
  if (room && sides.every((side) => room![side] === next[side])) return
  room = next
  emit('room', next)
}

/** What stays in view of the levels, before all else on the map */
function getKeyLeast(): number {
  if (!hasKey.value) return 0
  return isKeyFolded.value
    ? keyPartHeight.value + PLATE_EDGE / 2
    : listLeast.value
}

function updateHeights(): void {
  updateCramped()
  const height = mapHeight.value
  if (!root.value || !plate.value || height === 0) {
    heightLimit.value = undefined
    return
  }
  const legendBottom = height - root.value.offsetTop
  const sliderSide = props.slider?.element && sliderLeft(props.slider.element)
  const underSlider =
    sliderSide !== undefined &&
    plate.value.getBoundingClientRect().right > sliderSide
  // The controls at the top of the map are drawn over the legend
  const controlsOnTop = mapElement.value?.querySelector<HTMLElement>(
    '.mapcomponent__controls-container',
  )
  const above = header.value?.offsetHeight ?? 0
  const topInset = above
    ? 0
    : Math.min(controlsOnTop?.offsetHeight ?? 0, MAX_TOP_INSET)
  const limit = maxLegendHeight(
    height - above,
    legendBottom,
    underSlider,
    underSlider ? Math.max(topInset, buttonsInset() - above) : topInset,
    getKeyLeast(),
  )
  heightLimit.value = limit
  // Without the slider: whether the legend is under it depends on its width,
  // so on whether the levels are folded
  legendRoom.value = maxLegendHeight(
    height - above,
    legendBottom,
    false,
    topInset,
  )
  updateRoom(limit)
  roomBelowRun.value = getRoomBelowRun(legendBottom)
  const shownLimit = Math.min(limit, roomBelowRun.value ?? Infinity)
  isScrolling.value = plate.value.scrollHeight > shownLimit
}

watch(
  [
    mapHeight,
    mapWidth,
    headerHeight,
    position,
    plateWidth,
    plateHeight,
    probeHeight,
    keyListHeight,
    sliderValueWidth,
    statusWidth,
    statusHeight,
    isRunBelow,
    isRunBeforeColours,
    coloursAndReadoutHeight,
    // The toolbar takes another line when a run is chosen
    () => props.run && controlsOnTopHeight.value,
    runHeight,
    keyRow,
    keyPartHeight,
    isKeyFolded,
    () => props.levels.length,
    () => props.isLow,
    () => props.runSaidAbove,
    () => props.run,
    () => props.slider?.element,
    () => props.slider?.right,
  ],
  updateHeights,
  { flush: 'post' },
)
onBeforeUnmount(() => emit('room', undefined))

// Keys that scroll the legend must not reach the shortcuts of the map
function onKeydown(event: KeyboardEvent): void {
  if (!isScrolling.value) return
  if (/^(Arrow|Page|Home|End| $)/.test(event.key)) event.stopPropagation()
}

// With the values as they are, also when the labels are rounded
const barLabel = computed(
  () =>
    `${headingLine.value || props.title}: ${values.value[0]} – ${values.value.at(-1)}`,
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

/* Never wider than the legend is without the levels */
.map-legend__readout {
  max-width: min(100%, 282px);
  padding-inline: 8px 4px;
}

/* With too little room for all, the value and the scale with its mark are in
   view, and the levels are below them */
.map-legend__plate--reading {
  display: flex;
  flex-direction: column;
}

.map-legend__plate--reading > * {
  flex: none;
}

.map-legend__plate--reading > :not(.map-legend__readout, [data-legend-part]) {
  order: 1;
}

/* Two parts, never one scale */
.map-legend__part--next {
  margin-top: 3px;
  padding-top: 3px;
  border-top: var(--ui-border-width) solid var(--ui-border);
}

.map-legend__plate--cramped {
  padding-block: 1px 0;
}

.map-legend__plate--cramped .map-legend__part--next {
  margin-top: 0;
  padding-top: 1px;
}

.map-legend__plate--cramped .map-legend__heading {
  margin-bottom: 0;
}

/* The configured title of the scale, below what says what the colours are of */
.map-legend__plate--cramped .map-legend__title--extra {
  display: none;
}

/* The line between the run and the rest is part of the run, so that the legend
   without the run has the same size wherever the run is */
.map-legend__run--above {
  margin-bottom: 3px;
  padding-bottom: 3px;
  border-bottom: var(--ui-border-width) solid var(--ui-border);
}

.map-legend__plate--cramped .map-legend__run--above {
  margin-bottom: 0;
  padding-bottom: 1px;
}

.map-legend__run {
  max-width: min(100%, 360px);
  padding-inline: 8px;
}

/* The levels come first; what the legend says of the run is below the rest */
.map-legend__plate--run-below {
  display: flex;
  flex-direction: column;
}

.map-legend__plate--run-below > * {
  flex: none;
}

.map-legend__plate--run-below > .map-legend__run {
  order: 1;
}

.map-legend__plate--run-before-colours > .map-legend__colours {
  order: 2;
}

.map-legend__plate--scale-first > .map-legend__colours {
  display: flex;
  flex-direction: column;
}

.map-legend__plate--scale-first .map-legend__scale {
  order: -1;
}

.map-legend__run p {
  margin: 0;
}

.map-legend__run-note {
  color: var(--ui-muted);
  font-size: 0.85em;
}

.map-legend__heading,
.map-legend__title {
  margin: 0 0 2px;
  padding-inline: 8px;
}

.map-legend__heading {
  display: flex;
  flex-wrap: wrap;
  font-weight: 600;
}

/* With little room the name gives way first; when even a short name and the
   period do not fit on one line, the period goes to a second line and the name
   has the first. The unit is never cut */
.map-legend__name {
  display: flex;
  flex: 1 1 8ch;
  max-width: max-content;
  min-width: 0;
}

.map-legend__separator {
  flex: none;
  white-space: pre;
}

.map-legend__quantity {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.map-legend__details {
  flex: 0 1 auto;
  max-width: 100%;
  white-space: pre-wrap;
}

.map-legend__unit {
  white-space: nowrap;
}

.map-legend__title--below,
.map-legend__swatches,
.map-legend__note {
  font-size: 0.85em;
}

.map-legend__age {
  white-space: nowrap;
}

.map-legend__age--below {
  display: block;
}

.map-legend__title--below {
  color: var(--ui-muted);
}

.map-legend__swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  margin: 2px 0;
  padding-inline: 8px;
  list-style: none;
}

.map-legend__swatches li {
  display: flex;
  align-items: center;
  gap: 4px;
}

.map-legend__swatch {
  width: 12px;
  height: 12px;
  border: 1px solid var(--ui-muted);
}

.map-legend__note {
  padding-inline: 8px;
  font-weight: 600;
}

.map-legend__scale--loading {
  visibility: hidden;
}

.map-legend__failed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 2px 0 4px;
  padding-inline: 8px;
}

.map-legend__caption {
  margin: 0 0 2px;
  padding-inline: 8px;
  color: var(--ui-muted);
  font-size: 0.85em;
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
  /* In the corner, so it never makes the plate scroll */
  top: 0;
  left: 0;
  visibility: hidden;
  white-space: nowrap;
  font-size: 0.85em;
}
</style>
