<template>
  <LocationsMapControl
    v-if="controls && hasLocations"
    v-model:showLocations="showLocations"
    v-model:hiddenKinds="hiddenKinds"
    :kinds="namedKinds"
    :kindsAs="layout.kinds"
    :thresholdKey="thresholdKey"
    :selectionWidth="layout.selection"
    :locations="locations"
    :selectedLocationIds="selectedLocationIds"
    @changeLocationIds="emit('changeLocationIds', $event)"
  />
  <MapFilterLabel
    v-if="hasLocations && isFiltered"
    v-model:hideOthers="warningLevels.hideOthers"
    :status="status"
    :fullText="texts[0]"
    :text="labelForms[layout.label] ?? texts[0]"
    :levelText="levelText"
    :clearable="!!status.level && !isShort"
    :kindNames="kindNames"
    @clearLevel="warningLevels.clearLevels()"
    @showKind="showKind"
    @showLocations="showLocations = true"
    @zoom="zoomToCrossing"
    @showAll="showAll"
    @focusLost="focusBar"
  />
  <!-- Finds the row, and has the height of a small control as its width -->
  <span
    ref="probe"
    class="locations-map-bar__probe"
    aria-hidden="true"
    :data-wanted-width="wantedWidth"
  />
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
import { useBreakpoints } from '@/services/useBreakpoints'
import { useMap } from '@/services/useMap'
import { useWarningLevelsStore } from '@/stores/warningLevels'

interface Props {
  /** Off while something else has the place of the controls */
  controls: boolean
  locations?: Location[]
  geojson: FeatureCollection<Geometry, Location>
  kinds: LocationKind[]
  selectedLocationIds: string[]
  thresholdFilter?: LocationThresholdFilter
  thresholdKey?: ThresholdKey
  settings: DeepRequiredMapSettings['locationsLayer']
}

const props = withDefaults(defineProps<Props>(), { locations: () => [] })
const showLocations = defineModel<boolean>('showLocations', { required: true })
const hiddenKinds = defineModel<string[]>('hiddenKinds', { required: true })
const emit = defineEmits<{
  changeLocationIds: [locationIds: string[]]
  /** Asks to move the map to a location */
  show: [locationId: string]
}>()

const { t } = useI18n()
const { map, zoom } = useMap()
const { mobile } = useBreakpoints()
const warningLevels = useWarningLevelsStore()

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
const labelForms = computed(() =>
  mobile.value ? texts.value.slice(-1) : [...new Set(texts.value)],
)
const isShort = computed(
  () => mobile.value || layout.value.label === labelForms.value.length - 1,
)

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

function measure() {
  if (!row.value || !probe.value) return
  neighbours.value = [...row.value.children].filter(
    (element): element is HTMLElement =>
      element instanceof HTMLElement && !isOwn(element),
  )
  const style = getComputedStyle(row.value)
  const gap = Number.parseFloat(style.columnGap) || 0
  const padding =
    Number.parseFloat(style.paddingInlineStart) +
    Number.parseFloat(style.paddingInlineEnd)
  smallSize.value = probe.value.offsetWidth
  const controlSize = probe.value.offsetHeight

  // Over the map the row is as wide as what is in it, up to the column of the
  // map controls; in the toolbar it takes the room there is
  const map = row.value.offsetParent as HTMLElement | null
  const width =
    style.position === 'absolute' && map
      ? map.clientWidth - controlSize - 12
      : row.value.clientWidth
  const inner = width - padding
  const others = neighbours.value.reduce(
    (sum, element) => sum + element.offsetWidth + gap,
    0,
  )

  const { fontFamily, fontSize } = getComputedStyle(probe.value)
  const font = `500 ${fontSize} ${fontFamily}`
  const icon = Math.max(smallSize.value, 26)
  // Two buttons with a divider next to each, and the room between the chips
  const control = 2 * controlSize + 8 + 2 * gap
  const labels = isFiltered.value
    ? labelForms.value.map((text, index) => {
        const clear =
          status.value.level && index < labelForms.value.length - 1
            ? smallSize.value
            : 0
        // The warning is in bold
        return (
          textWidth(text, `600 ${fontSize} ${fontFamily}`) +
          controlSize +
          12 +
          clear
        )
      })
    : []
  const widths = {
    control,
    menuIcon: MENU_ICON,
    kinds: props.kinds.length * icon + 8,
    namedKinds:
      props.kinds.reduce(
        (sum, { label }) =>
          sum + icon + (label ? textWidth(label, font) + 8 : 0),
        0,
      ) + 8,
    labels,
    selection: selectionText.value
      ? textWidth(selectionText.value, font) + 10
      : 0,
  }
  if (!hasLocations.value) wantedWidth.value = 0
  else if (props.controls) {
    wantedWidth.value = control + widths.kinds + SHORT_LABEL
  } else wantedWidth.value = isFiltered.value ? SHORT_LABEL : 0
  const least = control + MENU_ICON + (labels.at(-1) ?? 0)
  // When the others leave no room it is on a row of its own
  const available = inner - others >= least ? inner - others : inner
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

function focusBar() {
  row.value?.querySelector<HTMLElement>('[data-locations-bar] button')?.focus()
}
</script>

<style scoped>
.locations-map-bar__probe {
  position: absolute;
  visibility: hidden;
  width: var(--ui-control-height-sm);
  height: var(--ui-control-height);
  font-size: var(--ui-font-size);
}
</style>
