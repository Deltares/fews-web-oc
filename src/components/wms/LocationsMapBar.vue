<template>
  <PanelRowPart
    v-if="controls && hasLocations"
    part="secondSelection"
    :entries="[
      {
        id: 'locations',
        name: t('mapFilters.locations'),
        icon: showLocations ? 'mdi-map-marker' : 'mdi-map-marker-off',
        action: () => control?.open(),
      },
    ]"
  >
    <LocationsMapControl
      ref="control"
      v-model:showLocations="showLocations"
      v-model:hiddenKinds="hiddenKinds"
      :kinds="namedKinds"
      :kindsAs="phone === 'button' ? 'button' : layout.kinds"
      :named="named"
      :thresholdKey="thresholdKey"
      :selectionWidth="layout.selection"
      :locations="locations"
      :selectedLocationIds="selectedLocationIds"
      :geojson="geojson"
      :drawnIds="drawnIds"
      :canOpen="settings.singleClickAction"
      @changeLocationIds="emit('changeLocationIds', $event)"
      @point="askByKeyboard"
      @show="emit('ask', { locationId: $event, by: 'list' })"
      @open="emit('open', $event)"
    />
  </PanelRowPart>
  <Teleport :to="filterHost" :disabled="!filterHost">
    <MapFilterLabel
      v-if="hasLocations && isFiltered"
      ref="filterLabel"
      v-model:hideOthers="warningLevels.hideOthers"
      :status="status"
      :fullText="texts[0]"
      :text="phone ? texts[1] : (labelForms[layout.label] ?? texts[0])"
      :levelText="levelText"
      :clearable="isClearable"
      :line="!!phone"
      :kindNames="kindNames"
      @clearLevel="warningLevels.clearLevels()"
      @showKind="showKind"
      @showLocations="showLocations = true"
      @zoom="zoomToCrossing"
      @showAll="showAll"
    />
  </Teleport>
  <!-- Finds the row, and has the height of a small control as its width; in it
       is the least width of the button of a kind -->
  <span
    ref="probe"
    class="locations-map-bar__probe"
    aria-hidden="true"
    :data-wanted-width="wantedWidth"
  >
    <span ref="kindProbe" class="locations-map-bar__kind-probe" />
  </span>
</template>

<script setup lang="ts">
/**
 * What the map bar says about the locations: the control with their kinds, and
 * a label while a filter leaves something out. Together with the other controls
 * they stay on one row as long as there is room for their shortest forms.
 */
import type { Location } from '@deltares/fews-pi-requests'
import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import type { FeatureCollection, Geometry } from 'geojson'
import {
  computed,
  nextTick,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import LocationsMapControl from '@/components/wms/LocationsMapControl.vue'
import MapFilterLabel from '@/components/wms/MapFilterLabel.vue'
import {
  getMapFilterStatus,
  isMapFiltered,
  nameLocationKinds,
  toFilteredLocations,
  type LocationKind,
  type LocationThresholdFilter,
} from '@/lib/map'
import {
  getFilterBarLayout,
  SHORT_LABEL,
  type FilterBarLayout,
} from '@/lib/map/filterBarLayout'
import { getFilterTexts, getLevelText } from '@/lib/map/filterText'
import type { DeepRequiredMapSettings } from '@/lib/topology/componentSettings'
import type { ThresholdKey } from '@/lib/thresholds/thresholdKey'
import { useMap } from '@/services/useMap'
import type { AskedLocation } from '@/services/usePointedLocation'
import type { PhoneControls } from '@/services/usePhoneControls'
import { useWarningLevelsStore } from '@/stores/warningLevels'

interface Props {
  /** Off while something else has the place of the controls */
  controls: boolean
  locations?: Location[]
  geojson: FeatureCollection<Geometry, Location>
  /** The locations that are drawn on the map */
  drawnIds?: ReadonlySet<string>
  kinds: LocationKind[]
  selectedLocationIds: string[]
  thresholdFilter?: LocationThresholdFilter
  thresholdKey?: ThresholdKey
  settings: DeepRequiredMapSettings['locationsLayer']
  /** On a phone: all behind one button, or in a row that slides */
  phone?: PhoneControls
  /** With one button: whether there is room for a text in it */
  named?: boolean
  /** On a phone the label has a place of its own */
  filterHost?: HTMLElement | null
}

const props = withDefaults(defineProps<Props>(), { locations: () => [] })
const showLocations = defineModel<boolean>('showLocations', { required: true })
const hiddenKinds = defineModel<string[]>('hiddenKinds', { required: true })
const emit = defineEmits<{
  changeLocationIds: [locationIds: string[]]
  /** Asks to move the map to a location */
  show: [locationId: string]
  /** The list asks for the card of a location; nothing when it is left */
  ask: [asked: AskedLocation | undefined]
  /** As a click on the location */
  open: [locationId: string]
}>()

function askByKeyboard(locationId: string | undefined) {
  emit('ask', locationId ? { locationId, by: 'keyboard' } : undefined)
}

const { t } = useI18n()
const { map, zoom } = useMap()
const warningLevels = useWarningLevelsStore()

const control = useTemplateRef('control')
const hasLocations = computed(() => props.locations.length > 0)

const kindNames = computed(() =>
  nameLocationKinds(props.kinds, {
    other: t('search.otherLocations'),
    points: t('mapFilters.points'),
    lines: t('mapFilters.lines'),
    areas: t('mapFilters.areas'),
  }),
)
const namedKinds = computed(() =>
  props.kinds.map((kind) => ({ kind, name: kindNames.value.get(kind.id)! })),
)

const filteredLocations = computed(() =>
  toFilteredLocations(props.geojson, props.settings),
)
const status = computed(() =>
  getMapFilterStatus(filteredLocations.value, {
    showLocations: showLocations.value,
    hiddenKinds: hiddenKinds.value,
    levelLocationIds: props.thresholdFilter?.locationIds,
    hideOthers: warningLevels.hideOthers,
    zoom: zoom.value,
    selectedLocationIds: props.selectedLocationIds,
  }),
)
const isFiltered = computed(() => isMapFiltered(status.value))

const levelText = computed(() =>
  getLevelText(
    warningLevels.selectedWarningLevels.map(
      ({ name, severity }) => name || t('thresholds.severity', { severity }),
    ),
    translate,
  ),
)

function translate(
  key: string,
  named: Record<string, unknown>,
  plural?: number,
): string {
  return plural === undefined ? t(key, named) : t(key, named, plural)
}

const texts = computed(() =>
  getFilterTexts(status.value, levelText.value, translate),
)
const labelForms = computed(() => [...new Set(texts.value)])
/** Not next to a text without the level, or where there is only a number */
const isClearable = computed(() => {
  const { level, hiddenCrossings } = status.value
  if (!level) return false
  if (props.phone) return hiddenCrossings === 0
  return layout.value.label !== labelForms.value.length - 1
})

function showKind(id: string) {
  hiddenKinds.value = hiddenKinds.value.filter((hidden) => hidden !== id)
}

/** To the crossing nearest to the middle of the map, at a zoom that shows it */
function zoomToCrossing() {
  const center = map?.getCenter()
  if (!center) return
  // Rather one that no other filter still hides
  const { outsideZoom, onlyOutsideZoom } = status.value
  const outside = new Set(
    onlyOutsideZoom.length ? onlyOutsideZoom : outsideZoom,
  )
  const distance = ({ lon, lat }: Location) =>
    Math.hypot(Number(lon) - center.lng, Number(lat) - center.lat) || 0
  const [nearest] = props.locations
    .filter(({ locationId }) => outside.has(locationId))
    .sort((a, b) => distance(a) - distance(b))
  if (nearest) emit('show', nearest.locationId)
}

async function showAll() {
  if (status.value.level) warningLevels.clearLevels()
  const own = new Set(props.kinds.map(({ id }) => id))
  hiddenKinds.value = hiddenKinds.value.filter((id) => !own.has(id))
  showLocations.value = true
  await nextTick()
  zoomToCrossing()
}

// How much of it there is room for

const layout = shallowRef<FilterBarLayout>({
  kinds: 'icons',
  label: 0,
  selection: 0,
})
const probe = useTemplateRef<HTMLElement>('probe')
const kindProbe = useTemplateRef<HTMLElement>('kindProbe')
const row = shallowRef<HTMLElement | null>(null)
const neighbours = shallowRef<HTMLElement[]>([])
const smallSize = ref(0)
/**
 * What the toolbar keeps free for the bar: the kinds as icons and a short
 * label. The same with and without a filter, so that what else is in the
 * toolbar does not depend on what the user did before.
 */
const wantedWidth = ref(0)

const selectionText = computed(
  () =>
    props.locations.find(
      ({ locationId }) => locationId === props.selectedLocationIds[0],
    )?.shortName ?? '',
)

/** The icon in the button of the menu, with the room next to it */
const MENU_ICON = 26

let canvas: CanvasRenderingContext2D | null = null
function textWidth(text: string, font: string): number {
  canvas ??= document.createElement('canvas').getContext('2d')
  if (!canvas) return 0
  canvas.font = font
  return Math.ceil(canvas.measureText(text).width)
}

const isOwn = (element: Element) =>
  element === probe.value ||
  element.matches('[data-locations-bar]') ||
  element.querySelector('[data-locations-bar]') !== null

/** For the controls that slide: what the layer leaves when all of it shows */
function getSlidingRoom(sliding: HTMLElement, gap: number): number {
  const bar = sliding.closest('[data-phone-controls]')
  const layer = bar?.querySelector('[data-map-bar-layer]')
  const title = layer?.querySelector('[data-map-bar-title]')
  const cut = title ? title.scrollWidth - title.clientWidth : 0
  const width = layer?.clientWidth ? layer.clientWidth + cut + gap : 0
  return (bar?.clientWidth ?? 0) - width
}

/** The room in the row for the bar and the controls next to it */
function getInnerWidth(
  element: HTMLElement,
  controlSize: number,
  gap: number,
): number {
  if (props.phone) return getSlidingRoom(element, gap)
  const style = getComputedStyle(element)
  const padding =
    Number.parseFloat(style.paddingInlineStart) +
    Number.parseFloat(style.paddingInlineEnd)
  // Over the map the row is as wide as what is in it, up to the column of the
  // map controls; in the toolbar it takes the room there is
  const map = element.offsetParent as HTMLElement | null
  const width =
    style.position === 'absolute' && map
      ? map.clientWidth - controlSize - 12
      : element.clientWidth
  return width - padding
}

/** Of each form of the label; none when it is not in the row */
function getLabelWidths(controlSize: number, font: string): number[] {
  if (!isFiltered.value || props.phone) return []
  const last = labelForms.value.length - 1
  return labelForms.value.map((text, index) => {
    const clear = status.value.level && index < last ? smallSize.value : 0
    return textWidth(text, font) + controlSize + 12 + clear
  })
}

function measure() {
  if (!row.value || !probe.value || props.phone === 'button') return
  neighbours.value = [...row.value.children].filter(
    (element): element is HTMLElement =>
      element instanceof HTMLElement && !isOwn(element),
  )
  const gap = Number.parseFloat(getComputedStyle(row.value).columnGap) || 0
  smallSize.value = probe.value.offsetWidth
  const controlSize = probe.value.offsetHeight
  const kindSize = kindProbe.value?.offsetWidth ?? smallSize.value
  const inner = getInnerWidth(row.value, controlSize, gap)
  const others = neighbours.value.reduce(
    (sum, element) => sum + element.offsetWidth + gap,
    0,
  )

  const { fontFamily, fontSize } = getComputedStyle(probe.value)
  const font = `500 ${fontSize} ${fontFamily}`
  const icon = Math.max(smallSize.value, 26)
  // Two buttons with a divider next to each, and the room between the chips
  const control = 2 * controlSize + 8 + 2 * gap
  // The warning is in bold
  const labels = getLabelWidths(controlSize, `600 ${fontSize} ${fontFamily}`)
  const widths = {
    control,
    menuIcon: MENU_ICON,
    kinds: props.kinds.length * Math.max(kindSize, 26) + 8,
    namedKinds:
      props.kinds.reduce(
        (sum, { label }) =>
          sum + icon + (label ? textWidth(label, font) + 8 : 0),
        0,
      ) + 8,
    labels,
    // In a row that slides it is only in the menu
    selection:
      selectionText.value && !props.phone
        ? textWidth(selectionText.value, font) + 10
        : 0,
  }
  if (!hasLocations.value) wantedWidth.value = 0
  else if (props.controls) {
    wantedWidth.value = control + widths.kinds + SHORT_LABEL
  } else wantedWidth.value = isFiltered.value ? SHORT_LABEL : 0
  const least = control + MENU_ICON + (labels.at(-1) ?? 0)
  // When the others leave no room it is on a row of its own
  const besideOthers = inner - others >= least ? inner - others : inner
  // On a phone the label is not in the row, so the kinds get the room for it
  const available = props.phone ? inner - others + SHORT_LABEL : besideOthers
  const next = getFilterBarLayout({ ...widths, available })
  const { kinds, label, selection } = layout.value
  if (
    next.kinds !== kinds ||
    next.label !== label ||
    next.selection !== selection
  ) {
    layout.value = next
  }
}

onMounted(() => {
  row.value = probe.value?.parentElement ?? null
  measure()
})
useResizeObserver(
  () => (row.value ? [row.value, ...neighbours.value] : []),
  measure,
)
useResizeObserver(() => row.value?.offsetParent as HTMLElement, measure)
useMutationObserver(row, measure, { childList: true })
watch(
  [
    labelForms,
    isFiltered,
    namedKinds,
    selectionText,
    hasLocations,
    () => props.controls,
  ],
  measure,
  { flush: 'post' },
)

/** The label goes with what it was about, so the focus goes to the control */
const filterLabel = useTemplateRef('filterLabel')
watch(isFiltered, async (filtered) => {
  const label = filterLabel.value?.$el as Element | undefined
  if (filtered || !label?.contains(document.activeElement)) return
  await nextTick()
  row.value
    ?.querySelector<HTMLElement>('[data-locations-bar] button')
    ?.focus({ preventScroll: true })
})
</script>

<style scoped>
.locations-map-bar__probe {
  position: absolute;
  visibility: hidden;
  width: var(--ui-control-height-sm);
  height: var(--ui-control-height);
  font-size: var(--ui-font-size);
}

.locations-map-bar__kind-probe {
  display: block;
  width: var(--ui-control-height-bar);
}
</style>
