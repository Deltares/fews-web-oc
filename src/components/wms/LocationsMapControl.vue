<template>
  <ControlChip v-if="hasLocations">
    <UiIconButton
      :icon="showLocations ? 'mdi-map-marker' : 'mdi-map-marker-off'"
      :label="t('search.showLocations')"
      :aria-pressed="showLocations"
      @click="showLocations = !showLocations"
    />
    <template v-if="showLocations">
      <UiDivider vertical />
      <span class="locations-map-control__categories">
        <UiTooltip
          v-for="category in categories"
          :key="category.value"
          :text="categoryLabel(category)"
          :delay="tooltipOpenDelay"
        >
          <template #activator="{ props: tooltipProps }">
            <UiButton
              v-bind="tooltipProps"
              size="sm"
              class="location-icon"
              :class="{
                'location-icon-selected': isIconSelected(category.value),
              }"
              :aria-label="categoryLabel(category)"
              :aria-pressed="isIconSelected(category.value)"
              @click="toggleIcon(category.value)"
            >
              <LocationGeometryIcon
                v-if="!category.isPointCategory"
                :hasPointFeatures="false"
                :hasNonPointFeatures="true"
                :isDark="isDark"
              />
              <UiIcon
                v-else-if="category.thresholdIconName || category.iconName"
                :name="
                  toResourceIcon(
                    category.thresholdIconName || category.iconName || '',
                  )
                "
                :size="16"
              />
              <svg
                v-else
                viewBox="0 0 16 16"
                width="16"
                height="16"
                aria-hidden="true"
              >
                <circle
                  cx="8"
                  cy="8"
                  r="5"
                  fill="#dfdfdf"
                  stroke="black"
                  stroke-width="1.5"
                />
              </svg>
            </UiButton>
          </template>
        </UiTooltip>
      </span>
      <UiDivider vertical />
      <MapControlPanel :label="t('search.selectedLocations')">
        <template #activator="{ props: activatorProps, open }">
          <UiButton
            v-bind="activatorProps"
            class="locations-search tw:min-w-0 tw:pe-1"
            :aria-label="t('search.selectedLocations')"
          >
            <span v-if="selectedLocations.length" class="tw:truncate">
              {{ formatLocationsText(selectedLocations) }}
            </span>
            <SelectIcon :active="open" />
          </UiButton>
        </template>
        <LocationsLegend
          v-model="selectedLocationCategories"
          :items="categories"
          :isDark="isDark"
        />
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
import { UiTooltip } from '@/components/ui/tooltip'
import SelectIcon from '@/components/general/SelectIcon.vue'
import LocationsLegend from './LocationsLegend.vue'
import { toResourceIcon } from '@/lib/icons'
import { useI18n } from 'vue-i18n'
import { useStorage } from '@vueuse/core'
import type { FeatureCollection, Geometry } from 'geojson'
import LocationGeometryIcon from '@/components/wms/locations/LocationGeometryIcon.vue'
import {
  getLocationCategory,
  getLocationGroupName,
  isNonPointGeometry,
  isPointGeometry,
} from '@/lib/map/locations'
import { useMapIsDark } from '@/services/useMapIsDark'

type TreeNode = {
  id: string
  title: string
  iconName?: string
  children?: TreeNode[]
}

type LocationWithIconLabel = Location & {
  iconLabel?: string
}

type IconOption = {
  category: string
  iconLabel?: string
  iconName?: string
  thresholdIconName?: string
  value: string
  isPointCategory: boolean
  hasPointFeatures: boolean
  hasNonPointFeatures: boolean
}

const { t } = useI18n()
const isDark = useMapIsDark()

interface Props {
  locations?: Location[]
  geojson: FeatureCollection<Geometry, Location>
  locationToChildrenMap?: Map<string, Location[]>
  selectedLocationIds: string[]
  maxWidth?: string | number
  width?: string | number
  tooltipOpenDelay?: number
}

const props = withDefaults(defineProps<Props>(), {
  locations: () => [],
  tooltipOpenDelay: 500,
})

const showLocations = defineModel<boolean>('showLocations', { default: true })

const selectedItems = ref<string[]>([])
const items = ref<TreeNode[]>([])
const selectedLocationCategories = defineModel<string[]>(
  'selectedLocationCategories',
  {
    default: () => [],
  },
)
const knownLocationCategories = useStorage<string[]>(
  'weboc-known-location-categories-v1.0.0',
  [],
  sessionStorage,
)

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

const hasLocations = computed(() => props.locations?.length)

const categories = computed(() => {
  const groupGeometry = new Map<
    string | undefined,
    { hasPointFeatures: boolean; hasNonPointFeatures: boolean }
  >()
  for (const feature of props.geojson.features) {
    const groupName = getLocationGroupName(feature.properties)
    const geometry = groupGeometry.get(groupName) ?? {
      hasPointFeatures: false,
      hasNonPointFeatures: false,
    }
    geometry.hasPointFeatures ||= isPointGeometry(feature.geometry)
    geometry.hasNonPointFeatures ||= isNonPointGeometry(feature.geometry)
    groupGeometry.set(groupName, geometry)
  }

  const items = new Map<string, IconOption>()

  props.geojson.features.forEach((feature) => {
    const location = feature.properties as LocationWithIconLabel
    const category = getLocationCategory(feature)
    if (!items.has(category)) {
      const featureIsPoint = isPointGeometry(feature.geometry)
      const geometry = groupGeometry.get(getLocationGroupName(location))!
      items.set(category, {
        category,
        iconName: location.iconName,
        iconLabel: location.iconLabel,
        thresholdIconName: featureIsPoint
          ? location.thresholdIconName
          : undefined,
        value: category,
        isPointCategory: featureIsPoint,
        ...geometry,
      })
    }
  })
  return Array.from(items.values()).toSorted((first, second) => {
    const firstHasIcon =
      first.isPointCategory &&
      (first.thresholdIconName !== undefined || first.iconName !== undefined)
    const secondHasIcon =
      second.isPointCategory &&
      (second.thresholdIconName !== undefined || second.iconName !== undefined)
    if (firstHasIcon && !secondHasIcon) return -1
    if (!firstHasIcon && secondHasIcon) return 1
    return (getLocationGroupName(first) ?? '').localeCompare(
      getLocationGroupName(second) ?? '',
    )
  })
})

watch(
  categories,
  (options) => {
    const categoryValues = options.map((category) => category.category)
    const newCategoryValues = categoryValues.filter(
      (category) => !knownLocationCategories.value.includes(category),
    )

    selectedLocationCategories.value = Array.from(
      new Set([...selectedLocationCategories.value, ...newCategoryValues]),
    )
    knownLocationCategories.value = Array.from(
      new Set([...knownLocationCategories.value, ...categoryValues]),
    )
  },
  { immediate: true },
)

function getLocationsFromIds(locationIds: string[]) {
  return locationIds
    .map((locationId) =>
      props.locations.find((location) => location.locationId === locationId),
    )
    .filter((location): location is Location => location !== undefined)
}

function categoryLabel(category: IconOption): string {
  return category.iconLabel ?? category.iconName ?? t('search.otherLocations')
}

function isIconSelected(iconValue: string): boolean {
  return selectedLocationCategories.value.includes(iconValue)
}

function toggleIcon(iconValue: string): void {
  selectedLocationCategories.value = isIconSelected(iconValue)
    ? selectedLocationCategories.value.filter((value) => value !== iconValue)
    : [...selectedLocationCategories.value, iconValue]
}

function buildTree(location: Location): TreeNode {
  const childLocations = props.locationToChildrenMap?.get(location.locationId)
  const children = childLocations?.map(buildTree)
  return {
    id: location.locationId,
    title: location.locationName ?? '',
    iconName: location.thresholdIconName || location.iconName,
    children,
  }
}

watch(
  () => props.locations,
  () => {
    items.value = props.locations
      .filter((location) => location.parentLocationId === undefined)
      .map(buildTree)
  },
  { immediate: true },
)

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
.locations-map-control__categories {
  display: flex;
  align-items: center;
  padding-inline: 2px;
}

.location-icon {
  padding-inline: 2px;
  opacity: 0.3;
}

.location-icon-selected {
  opacity: 1;
}
</style>
