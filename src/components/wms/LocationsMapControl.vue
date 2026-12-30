<template>
  <ControlChip data-locations-bar>
    <UiIconButton
      v-if="kindsAs !== 'button'"
      :icon="showLocations ? 'mdi-map-marker' : 'mdi-map-marker-off'"
      :label="t('search.showLocations')"
      :aria-pressed="showLocations"
      @click="showLocations = !showLocations"
    />
    <template v-if="showLocations || kindsAs === 'button'">
      <UiDivider v-if="kindsAs !== 'button'" vertical />
      <LocationKindToggles
        v-if="areKindsInBar"
        v-model:hiddenKinds="hiddenKinds"
        :kinds="kinds"
        :named="kindsAs === 'named'"
        :isDark="isDark"
        :tooltipDelay="tooltipOpenDelay"
      />
      <UiDivider v-if="areKindsInBar" vertical />
      <MapControlPanel
        v-model:open="isMenuOpen"
        :label="t('mapFilters.kindsMenu')"
      >
        <template #activator="{ props: activatorProps, open }">
          <UiButton
            v-bind="activatorProps"
            class="locations-search tw:min-w-0 tw:pe-1"
            :class="{ 'locations-search--button': kindsAs === 'button' }"
            :aria-label="menuLabel"
          >
            <UiIcon
              v-if="kindsAs === 'menu'"
              name="mdi-shape-outline"
              :size="16"
            />
            <template v-else-if="kindsAs === 'button'">
              <UiIcon
                :name="showLocations ? 'mdi-map-marker' : 'mdi-map-marker-off'"
              />
              <span v-if="named">{{ t('mapFilters.locations') }}</span>
            </template>
            <span
              v-if="selectedLocations.length && selectionWidth > 0"
              class="tw:truncate"
              :style="{ maxWidth: `${selectionWidth}px` }"
            >
              {{ formatLocationsText(selectedLocations) }}
            </span>
            <SelectIcon :active="open" />
          </UiButton>
        </template>
        <template #default="{ close, isSheet }">
          <UiSwitch
            v-if="kindsAs === 'button'"
            v-model="showLocations"
            :label="t('search.showLocations')"
            class="locations-map-control__switch"
          />
          <template v-if="showLocations">
            <LocationsLegend
              v-model:hiddenKinds="hiddenKinds"
              :kinds="kinds"
              :isDark="isDark"
            />
            <template v-if="thresholdKey?.levels.length">
              <UiDivider class="tw:my-2" />
              <ThresholdLevelsLegend
                v-model:selected="warningLevels.selectedWarningLevelIds"
                :levels="thresholdKey.levels"
                :canSelect="thresholdKey.canSelect"
                :kinds="kinds"
                :hiddenKinds="hiddenKinds"
              />
            </template>
            <UiDivider class="tw:my-2" />
            <UiList>
              <UiListSubheader>{{
                t('search.selectedLocations')
              }}</UiListSubheader>
              <UiListItem v-if="selectedLocations.length === 0">
                <span class="tw:text-(--ui-muted)">
                  {{ t('search.noSelectedLocation') }}
                </span>
              </UiListItem>
              <UiListItem
                v-for="location in selectedLocations"
                :key="location.locationId"
                :title="location.locationName"
              >
                <template #subtitle>
                  <span :class="listSubtitleClasses">
                    {{ t('search.locationId') }}: {{ location.locationId }}
                  </span>
                  <span
                    v-if="location.description"
                    :class="listSubtitleClasses"
                  >
                    {{ location.description }}
                  </span>
                </template>
              </UiListItem>
            </UiList>
            <LocationsOnMap
              :geojson="geojson"
              :drawnIds="drawnIds"
              :canOpen="canOpen"
              :thresholdKey="thresholdKey"
              @point="onPoint"
              @show="showLocation($event, isSheet ? close : undefined)"
              @open="openLocation($event, close)"
            />
          </template>
        </template>
      </MapControlPanel>
    </template>
  </ControlChip>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, ref, watch } from 'vue'
import { type Location } from '@deltares/fews-pi-requests'
import type { FeatureCollection, Geometry } from 'geojson'
import ControlChip from '@/components/wms/ControlChip.vue'
import MapControlPanel from '@/components/map/MapControlPanel.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { UiSwitch } from '@/components/ui/field'
import { UiList, UiListItem, UiListSubheader } from '@/components/ui/list'
import { listSubtitleClasses } from '@/components/ui/list/classes'
import SelectIcon from '@/components/general/SelectIcon.vue'
import LocationsLegend from './LocationsLegend.vue'
import LocationsOnMap from './LocationsOnMap.vue'
import { useI18n } from 'vue-i18n'
import LocationKindToggles from '@/components/wms/LocationKindToggles.vue'
import ThresholdLevelsLegend from '@/components/wms/ThresholdLevelsLegend.vue'
import type { LocationKind } from '@/lib/map'
import type { ThresholdKey } from '@/lib/thresholds/thresholdKey'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import type { FilterBarLayout } from '@/lib/map/filterBarLayout'
import { useMapIsDark } from '@/services/useMapIsDark'

const { t } = useI18n()
const isDark = useMapIsDark()
const warningLevels = useWarningLevelsStore()

const isMenuOpen = ref(false)
defineExpose({ open: () => (isMenuOpen.value = true) })

interface Props {
  locations?: Location[]
  kinds: { kind: LocationKind; name: string }[]
  thresholdKey?: ThresholdKey
  geojson?: FeatureCollection<Geometry, Location>
  /** The locations that are drawn on the map */
  drawnIds?: ReadonlySet<string>
  /** Whether a click on a location opens its chart */
  canOpen?: boolean
  /**
   * What there is room for: with their names, as icons, or in the menu. As a
   * `button` all of it is in the menu, also what switches the locations off.
   */
  kindsAs?: FilterBarLayout['kinds'] | 'button'
  /** Whether that button has a text next to its icon */
  named?: boolean
  /** In px, for the name of the selected location */
  selectionWidth?: number
  selectedLocationIds: string[]
  tooltipOpenDelay?: number
}

const props = withDefaults(defineProps<Props>(), {
  locations: () => [],
  geojson: () => ({ type: 'FeatureCollection', features: [] }),
  kindsAs: 'icons',
  selectionWidth: 160,
  tooltipOpenDelay: 500,
})

const areKindsInBar = computed(
  () => props.kindsAs === 'named' || props.kindsAs === 'icons',
)

const showLocations = defineModel<boolean>('showLocations', { default: true })

const hiddenKinds = defineModel<string[]>('hiddenKinds', { required: true })

const selectedItems = ref<string[]>([])
watch(selectedItems, (items) => onSelectLocationIds(items), { deep: true })

watch(
  () => props.selectedLocationIds,
  (ids) => {
    if (ids.length === 0 && selectedItems.value.length === 0) return
    selectedItems.value = ids
  },
  { deep: true },
)

const emit = defineEmits<{
  changeLocationIds: [locationIds: string[]]
  /** The keyboard is at a location in the list, or has left it */
  point: [locationId: string | undefined]
  /** A row was pressed and the list has closed, to see the location */
  show: [locationId: string]
  /** As a click on the location */
  open: [locationId: string]
}>()

/** What to show once the sheet no longer covers the map */
let shownAfter: string | undefined
function onPoint(locationId: string | undefined) {
  emit('point', locationId)
  if (locationId || !shownAfter) return
  emit('show', shownAfter)
  shownAfter = undefined
}
function showLocation(locationId: string, closeSheet?: () => void) {
  if (!closeSheet) return emit('point', locationId)
  shownAfter = locationId
  closeSheet()
}

function openLocation(locationId: string, close: () => void) {
  close()
  emit('open', locationId)
}

const selectedLocations = computed<Location[]>(() =>
  getLocationsFromIds(props.selectedLocationIds),
)

/** With the choice, while the kinds themselves are not in the bar */
const menuLabel = computed(() => {
  const names = formatLocationsText(selectedLocations.value)
  const label = t('mapFilters.kindsMenu')
  return names ? `${label}: ${names}` : label
})

function getLocationsFromIds(locationIds: string[]) {
  return locationIds
    .map((locationId) =>
      props.locations.find((location) => location.locationId === locationId),
    )
    .filter((location): location is Location => location !== undefined)
}

function onSelectLocationIds(ids: string[]) {
  emit('changeLocationIds', ids)
}

function formatLocationsText(locations: Location[]) {
  if (!locations.length) return
  if (locations.length > 1) {
    return (
      locations
        .slice(0, 1)
        .map((l) => l.shortName)
        .join(', ') + ` + ${locations.length - 1} more`
    )
  }
  return locations.map((l) => l.shortName).join(', ')
}
</script>

<style scoped>
/* The name of the layer next to it needs the room on the narrowest phones */
@media (width < 350px) {
  .locations-search--button :deep(.select-icon) {
    display: none;
  }
}

.locations-map-control__switch {
  justify-content: center;
  min-height: var(--ui-item-height);
  padding-inline: var(--ui-control-px);
}
</style>
