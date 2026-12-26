<template>
  <ControlChip data-locations-bar>
    <UiIconButton
      :icon="showLocations ? 'mdi-map-marker' : 'mdi-map-marker-off'"
      :label="t('search.showLocations')"
      :aria-pressed="showLocations"
      @click="showLocations = !showLocations"
    />
    <template v-if="showLocations">
      <UiDivider vertical />
      <LocationKindToggles
        v-if="kindsAs !== 'menu'"
        v-model:hiddenKinds="hiddenKinds"
        :kinds="kinds"
        :named="kindsAs === 'named'"
        :isDark="isDark"
        :tooltipDelay="tooltipOpenDelay"
      />
      <UiDivider v-if="kindsAs !== 'menu'" vertical />
      <MapControlPanel :label="t('mapFilters.kindsMenu')">
        <template #activator="{ props: activatorProps, open }">
          <UiButton
            v-bind="activatorProps"
            class="locations-search tw:min-w-0 tw:pe-1"
            :aria-label="menuLabel"
          >
            <UiIcon
              v-if="kindsAs === 'menu'"
              name="mdi-shape-outline"
              :size="16"
            />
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
          <UiListSubheader>{{ t('search.selectedLocations') }}</UiListSubheader>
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
              <span v-if="location.description" :class="listSubtitleClasses">
                {{ location.description }}
              </span>
            </template>
          </UiListItem>
        </UiList>
      </MapControlPanel>
    </template>
  </ControlChip>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, ref, watch } from 'vue'
import { type Location } from '@deltares/fews-pi-requests'
import ControlChip from '@/components/wms/ControlChip.vue'
import MapControlPanel from '@/components/map/MapControlPanel.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { UiList, UiListItem, UiListSubheader } from '@/components/ui/list'
import { listSubtitleClasses } from '@/components/ui/list/classes'
import SelectIcon from '@/components/general/SelectIcon.vue'
import LocationsLegend from './LocationsLegend.vue'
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

interface Props {
  locations?: Location[]
  kinds: { kind: LocationKind; name: string }[]
  thresholdKey?: ThresholdKey
  /** What there is room for: with their names, as icons, or in the menu */
  kindsAs?: FilterBarLayout['kinds']
  /** In px, for the name of the selected location */
  selectionWidth?: number
  selectedLocationIds: string[]
  tooltipOpenDelay?: number
}

const props = withDefaults(defineProps<Props>(), {
  locations: () => [],
  kindsAs: 'icons',
  selectionWidth: 160,
  tooltipOpenDelay: 500,
})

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

const emit = defineEmits(['changeLocationIds'])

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
