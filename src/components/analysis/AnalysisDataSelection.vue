<template>
  <div class="his-selection-container tw:h-full tw:p-2">
    <UiSelect
      v-model="filterId"
      :items="
        (props.filters ?? []).map((f) => ({ value: f.id, label: f.name }))
      "
      :label="t('common.filter')"
      class="tw:max-w-[250px]"
    />
    <SelectCard
      v-model="selectedParameterIds"
      :items="filteredParameterIds"
      :label="config.parameterSelection.name ?? t('analysis.parameters')"
      icon="mdi-tag"
      :getItemValue="(item) => item"
      :getItemTitle="parametersStore.getName"
      :multiple="true"
    />
    <SelectCard
      v-if="config.moduleInstanceSelection.enabled"
      v-model="selectedModuleInstanceIds"
      :items="filteredModuleInstanceIds"
      :label="config.moduleInstanceSelection.name ?? t('analysis.sources')"
      icon="mdi-cog"
      :multiple="true"
    />
    <SelectCard
      v-model="selectedLocationIds"
      :items="filteredLocations"
      :label="config.locationSelection.name ?? t('analysis.locations')"
      icon="mdi-map-marker-multiple"
      :getItemValue="getLocationId"
      :getItemTitle="getLocationTitle"
      :multiple="true"
    >
      <template #prepend-title>
        <AnalysisAttributesFilter
          v-if="config.locationAttributeSelection.enabled"
          :locations="locations"
          :attributes="config.locationAttributeSelection.attributes"
          @update:filteredLocationIds="selectedAttributeLocationIds = $event"
        />
      </template>
      <template #append-title>
        <UiPopover
          :label="t('analysis.locations')"
          max-width="28rem"
          v-model:open="showMap"
        >
          <template #activator="{ props }">
            <UiButton
              prepend-icon="mdi-map"
              :append-icon="showMap ? 'mdi-chevron-down' : 'mdi-chevron-right'"
              variant="text"
              :active="showMap"
              v-bind="props"
            >
              {{ t('analysis.showMap') }}
            </UiButton>
          </template>

          <div class="tw:w-[min(400px,80vw)] tw:h-[300px] tw:overflow-hidden">
            <AnalysisMap :boundingBox>
              <LocationsLayer
                v-if="filterLocationGeoJson.features.length"
                :locationsGeoJson="filterLocationGeoJson"
                :selectedLocationIds="selectedLocationIds"
                :locationsClickable="true"
                @click="onLocationClick"
              />
            </AnalysisMap>
          </div>
        </UiPopover>
      </template>
    </SelectCard>

    <div
      class="tw:flex tw:flex-wrap tw:justify-end tw:gap-y-2 tw:pt-2 tw:items-center"
    >
      <UiIconButton
        variant="text"
        @click="showDownloadDialog = true"
        :disabled="selectedFilters.length === 0"
        icon="mdi-download"
        :label="t('download.downloadTimeSeries')"
      />
      <TimeSeriesFileDownloadComponent
        v-model="showDownloadDialog"
        :filter="selectedFilters"
        :startTime="startTime"
        :endTime="endTime"
      />
      <UiSpacer />
      <AnalysisAddToButton
        :charts
        :filters="selectedFilters"
        :loadingNewCharts="isLoadingNewCharts"
        :loadingAddToChart="isLoadingAddToChart"
        @addToChart="addFilter"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import type {
  BoundingBox,
  Filter,
  Location,
  SelectionPanel,
} from '@deltares/fews-pi-requests'
import SelectCard from '@/components/general/SelectCard.vue'
import AnalysisMap from '@/components/analysis/AnalysisMap.vue'
import AnalysisAddToButton from '@/components/analysis/AnalysisAddToButton.vue'
import AnalysisAttributesFilter from '@/components/analysis/AnalysisAttributesFilter.vue'
import TimeSeriesFileDownloadComponent from '@/components/download/TimeSeriesFileDownloadComponent.vue'
import LocationsLayer from '@/components/wms/LocationsLayer.vue'
import { computed, ref, watch } from 'vue'
import type { MapLayerMouseEvent, MapLayerTouchEvent } from 'maplibre-gl'
import { useParametersStore } from '@/stores/parameters'
import {
  type Chart,
  type CollectionEmits,
  createNewChartsForFilters,
  addFilterToChart,
} from '@/lib/analysis'
import { useFilterLocations } from '@/services/useFilterLocations'
import { useTimeSeriesHeaders } from '@/services/useTimeSeries'
import { configManager } from '@/services/application-config'
import { createSelectionFilters } from '@/lib/analysis/selectionFilters'

interface Props {
  charts: Chart[]
  config: SelectionPanel
  filters?: Filter[]
  boundingBox?: BoundingBox
  isActive?: boolean
  startTime: Date
  endTime: Date
}

const props = defineProps<Props>()
const { t } = useI18n()
const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const showMap = ref(false)
const showDownloadDialog = ref(false)

const isLoadingNewCharts = ref(false)
const isLoadingAddToChart = ref(false)
const parametersStore = useParametersStore()

const filterId = ref<string | undefined>(props.filters?.[0]?.id)

const { locations, geojson } = useFilterLocations(
  baseUrl,
  () => (filterId.value ? [filterId.value] : []),
  { showAttributes: true },
)
const { timeSeriesHeaders } = useTimeSeriesHeaders(filterId)

const filteredHeaders = computed(() => {
  if (selectedAttributeLocationIds.value.length === 0) {
    return timeSeriesHeaders.value
  }
  return timeSeriesHeaders.value.filter((header) =>
    selectedAttributeLocationIds.value.includes(header.locationId),
  )
})

const emit = defineEmits<CollectionEmits>()

watch(filterId, clearSelections)
watch(() => props.isActive, clearSelections)
function clearSelections() {
  clearSelectedLocations()
  clearSelectedParameters()
  clearSelectedModuleInstances()
}

function clearSelectedLocations() {
  selectedLocationIds.value = []
  selectedAttributeLocationIds.value = []
}

function clearSelectedParameters() {
  selectedParameterIds.value = []
}

function clearSelectedModuleInstances() {
  selectedModuleInstanceIds.value = []
}

function getLocationId(location: Location) {
  return location.locationId
}

function getLocationTitle(location: Location) {
  return location.locationName ?? location.locationId
}

const filteredParameterIds = computed(() => filteredData.value.parameterIds)
const filteredModuleInstanceIds = computed(
  () => filteredData.value.moduleInstanceIds,
)
const filteredLocations = computed(() =>
  locations.value.filter((location) =>
    filteredData.value.locationIds.includes(location.locationId),
  ),
)
const selectedFilters = computed(() =>
  createSelectionFilters(
    filterId.value,
    selectedLocationIds.value,
    selectedParameterIds.value.map((id) => parametersStore.byId(id)),
    selectedModuleInstanceIds.value,
  ),
)

async function addFilter(chart?: Chart) {
  if (!selectedFilters.value.length) return

  if (chart === undefined) {
    isLoadingNewCharts.value = true
    const charts = await createNewChartsForFilters(selectedFilters.value)
    isLoadingNewCharts.value = false

    charts.forEach((newChart) => emit('addChart', newChart))
    return
  }

  if (chart.type !== 'filter') return

  const promises = selectedFilters.value.map((filter) =>
    addFilterToChart(chart, filter),
  )

  isLoadingAddToChart.value = true
  await Promise.all(promises)
  isLoadingAddToChart.value = false
}

const selectedLocationIds = ref<string[]>([])
const selectedParameterIds = ref<string[]>([])
const selectedModuleInstanceIds = ref<string[]>([])
const selectedAttributeLocationIds = ref<string[]>([])

const filteredData = computed(() => {
  const locationIds = selectedLocationIds.value
  const parameterIds = selectedParameterIds.value
  const moduleInstanceIds = selectedModuleInstanceIds.value

  const hasLocationIds = locationIds.length > 0
  const hasParameterIds = parameterIds.length > 0
  const hasModuleInstanceIds = moduleInstanceIds.length > 0

  const parameterIdsSet = new Set<string>()
  const moduleInstanceIdsSet = new Set<string>()
  const locationIdsSet = new Set<string>()

  filteredHeaders.value.forEach((header) => {
    const matchesLocation =
      !hasLocationIds || locationIds.includes(header.locationId)
    const matchesParameter =
      !hasParameterIds || parameterIds.includes(header.parameterId)
    const matchesModuleInstance =
      !hasModuleInstanceIds ||
      moduleInstanceIds.includes(header.moduleInstanceId ?? 'invalid')

    if (matchesLocation && matchesModuleInstance && header.parameterId) {
      parameterIdsSet.add(header.parameterId)
    }

    if (matchesLocation && matchesParameter && header.moduleInstanceId) {
      moduleInstanceIdsSet.add(header.moduleInstanceId)
    }

    if (matchesModuleInstance && matchesParameter && header.locationId) {
      locationIdsSet.add(header.locationId)
    }
  })

  return {
    parameterIds: Array.from(parameterIdsSet),
    moduleInstanceIds: Array.from(moduleInstanceIdsSet),
    locationIds: Array.from(locationIdsSet),
  }
})

const filterLocationGeoJson = computed(() => {
  return {
    ...geojson.value,
    features: geojson.value.features.filter((feature) =>
      filteredData.value.locationIds.includes(feature.properties?.locationId),
    ),
  }
})

function onLocationClick(event: MapLayerMouseEvent | MapLayerTouchEvent): void {
  if (!event.features) return
  const locationId = event.features[0].properties?.locationId
  if (!locationId) return

  // Toggle location id in array
  selectedLocationIds.value = selectedLocationIds.value.includes(locationId)
    ? selectedLocationIds.value.filter((id) => id !== locationId)
    : [...selectedLocationIds.value, locationId]
}
</script>

<style scoped>
.his-selection-container {
  display: grid;
  /* As wide as the drawer, also on a phone, so the buttons below can wrap */
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto 1fr 1fr 2fr;
  height: 100%;
}
</style>
