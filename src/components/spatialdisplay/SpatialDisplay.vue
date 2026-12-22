<template>
  <div class="container" ref="container">
    <TimeSeriesSplit :open="showChartPanel" :expanded="maximized || narrow">
      <div class="weboc-pane tw:relative tw:flex tw:h-full tw:flex-col">
        <SpatialDisplayComponent
          ref="spatialDisplay"
          :layer-name="props.layerName"
          :location-ids="props.locationIds"
          :latitude="props.latitude"
          :longitude="props.longitude"
          :group-id="groupId"
          v-model:task-run-id="taskRunId"
          :locations="filteredLocations"
          :geojson="thresholdGeojson"
          :location-threshold-filter="locationThresholdFilter"
          @changeLocationIds="onLocationsChange"
          @changeLayer="onLayerChange"
          :layer-capabilities="layerCapabilities"
          :bounding-box="boundingBox"
          :times="times"
          :settings="settings.map"
          :independent-context="independentContext"
          v-model:elevation="elevation"
          @update:ensemble-selection="ensembleSelection = $event"
          @update:current-time="currentTime = $event"
          @coordinate-click="onCoordinateClick"
        >
          <template #map><slot name="map" /></template>
        </SpatialDisplayComponent>
      </div>
      <template #time-series>
        <div
          v-if="showChartPanel"
          class="weboc-pane tw:relative tw:flex tw:h-full tw:flex-col"
        >
          <SpatialTimeSeriesDisplay
            :layerName="layerName"
            :locationIds="locationIds"
            :latitude="latitude"
            :longitude="longitude"
            :topologyNode="topologyNode"
            :settings="resolvedSettings"
            :currentTime="currentTime"
            :elevation="elevation"
            :ensembleSelection="ensembleSelection"
            :taskRunId="taskRunId"
          >
            <template #toolbar-append>
              <UiIconButton
                v-if="!narrow"
                size="sm"
                :label="
                  maximized ? 'Restore time series' : 'Maximize time series'
                "
                :icon="maximized ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
                @click="maximized = !maximized"
              />
              <UiIconButton
                size="sm"
                icon="mdi-close"
                label="Close time series"
                @click="closeTimeSeriesDisplay"
              />
            </template>
          </SpatialTimeSeriesDisplay>
        </div>
      </template>
    </TimeSeriesSplit>
  </div>
</template>

<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { computed, defineAsyncComponent, ref, useTemplateRef, watch } from 'vue'
import TimeSeriesSplit from '@/components/timeseries/TimeSeriesSplit.vue'
import SpatialDisplayComponent from '@/components/spatialdisplay/SpatialDisplayComponent.vue'
import { configManager } from '@/services/application-config'
import { useWmsLayerCapabilities } from '@/services/useWms'
import type { TopologyNode, Location } from '@deltares/fews-pi-requests'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useFilterLocations } from '@/services/useFilterLocations'
import {
  type ComponentSettings,
  getDefaultSettings,
} from '@/lib/topology/componentSettings'
import { useDateRegistry } from '@deltares/fews-web-oc-composables'
import type { NavigateRoute } from '@/lib/router'
import type { EnsembleSelection } from '@/lib/ensemble'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import { useLocationNamesStore } from '@/stores/locationNames'
import {
  applyThresholdCrossingsToFeatures,
  filterLocationsByThresholds,
} from '@/lib/thresholds/utils'
import { roundCoordinateToString } from '@/lib/coordinates'

const SpatialTimeSeriesDisplay = defineAsyncComponent(
  () => import('@/components/spatialdisplay/SpatialTimeSeriesDisplay.vue'),
)

interface Props {
  layerName?: string
  locationIds?: string
  latitude?: string
  longitude?: string
  topologyNode?: TopologyNode
  settings?: ComponentSettings
  independentContext?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  layerName: '',
  settings: () => getDefaultSettings(),
})

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()
const spatialDisplay = ref<InstanceType<typeof SpatialDisplayComponent>>()
defineExpose({
  getScreenshotContext: () => spatialDisplay.value?.getScreenshotContext(),
})

const taskRunId = ref<string>()
watch(
  () => props.layerName,
  () => {
    taskRunId.value = undefined
  },
)

const warningLevelsStore = useWarningLevelsStore()
const locationNamesStore = useLocationNamesStore()
const userSettings = useUserSettingsStore()

const boundingBox = computed(() => props.topologyNode?.boundingBox)
const filterIds = computed(() => props.topologyNode?.filterIds ?? [])
const filterOptions = computed(() => {
  const attributeIds = [
    props.settings.charts.timeSeriesChart.locationEnabledAttribute,
    props.settings.charts.timeSeriesTable.locationEnabledAttribute,
    props.settings.charts.verticalProfileChart.locationEnabledAttribute,
    props.settings.charts.metaDataPanel.locationEnabledAttribute,
    props.settings.map.locationsLayer.minZoom.levelLocationAttribute,
    props.settings.map.locationsLayer.maxZoom.levelLocationAttribute,
    props.settings.charts.dynamicReportDisplay.locationEnabledAttribute,
  ].filter((id): id is string => !!id)
  return {
    ...(userSettings.get('ui.map.showDataAvailability')?.value === true
      ? { showTimeSeriesInfo: true }
      : {}),
    ...(attributeIds.length > 0 ? { showAttributes: true, attributeIds } : {}),
  }
})

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const { layerCapabilities, times } = useWmsLayerCapabilities(
  baseUrl,
  () => props.layerName,
  taskRunId,
  !props.independentContext,
)

function getDisplayEnabledFromLocationAttributes(
  locations: Location[],
  attributeId: string | undefined,
  defaultValue: boolean,
): boolean {
  if (!attributeId) return defaultValue
  for (const location of locations) {
    const attr = location?.attributes?.find((a) => a.id === attributeId)
    if (attr !== undefined) {
      if (defaultValue && attr.value === 'false') return false
      if (!defaultValue && attr.value === 'true') return true
    }
  }
  return defaultValue
}

const groupId = computed(
  () => props.topologyNode?.gridDisplaySelection?.groupId,
)

const { locations, geojson } = useFilterLocations(
  baseUrl,
  filterIds,
  filterOptions,
)
watch(locations, (newLocations) => {
  locationNamesStore.addLocationNames(newLocations ?? [])
})

const selectedLocations = computed<Location[] | undefined>(() => {
  if (!props.locationIds) return undefined
  const locationIdList = props.locationIds.split(',') ?? []
  const locationList: Location[] = []

  for (let locationId of locationIdList) {
    let match = locations.value?.find((l) => l.locationId === locationId)
    if (match) {
      locationList.push(match)
    }
  }
  return locationList
})

const resolvedSettings = computed<ComponentSettings>(() => {
  const selected = selectedLocations.value ?? []
  return {
    ...props.settings,
    charts: {
      ...props.settings.charts,
      timeSeriesChart: {
        ...props.settings.charts.timeSeriesChart,
        enabled: getDisplayEnabledFromLocationAttributes(
          selected,
          props.settings.charts.timeSeriesChart.locationEnabledAttribute,
          props.settings.charts.timeSeriesChart.enabled,
        ),
      },
      timeSeriesTable: {
        ...props.settings.charts.timeSeriesTable,
        enabled: getDisplayEnabledFromLocationAttributes(
          selected,
          props.settings.charts.timeSeriesTable.locationEnabledAttribute,
          props.settings.charts.timeSeriesTable.enabled,
        ),
      },
      verticalProfileChart: {
        ...props.settings.charts.verticalProfileChart,
        enabled: getDisplayEnabledFromLocationAttributes(
          selected,
          props.settings.charts.verticalProfileChart.locationEnabledAttribute,
          props.settings.charts.verticalProfileChart.enabled,
        ),
      },
      metaDataPanel: {
        ...props.settings.charts.metaDataPanel,
        enabled: getDisplayEnabledFromLocationAttributes(
          selected,
          props.settings.charts.metaDataPanel.locationEnabledAttribute,
          props.settings.charts.metaDataPanel.enabled,
        ),
      },
      dynamicReportDisplay: {
        ...props.settings.charts.dynamicReportDisplay,
        enabled: getDisplayEnabledFromLocationAttributes(
          selected,
          props.settings.charts.dynamicReportDisplay.locationEnabledAttribute,
          props.settings.charts.dynamicReportDisplay.enabled,
        ),
      },
    },
  }
})

const selectedCrossings = computed(() => {
  return warningLevelsStore.selectedCrossings.filter(
    (crossing, index, self) =>
      index === self.findIndex((c) => c.locationId === crossing.locationId),
  )
})
const selectedSeverities = computed(() =>
  warningLevelsStore.selectedWarningLevels.map((level) => level.severity),
)
const filteredLocations = computed(() => {
  if (warningLevelsStore.selectedWarningLevelIds.length === 0) {
    return locations.value
  }
  return filterLocationsByThresholds(
    locations.value,
    selectedSeverities.value,
    selectedCrossings.value,
  )
})
const thresholdGeojson = computed(() => {
  if (warningLevelsStore.selectedWarningLevelIds.length === 0) {
    return geojson.value
  }
  return {
    ...geojson.value,
    features: applyThresholdCrossingsToFeatures(
      geojson.value.features,
      selectedCrossings.value,
    ),
  }
})
const locationThresholdFilter = computed(() => {
  if (warningLevelsStore.selectedWarningLevelIds.length === 0) {
    return undefined
  }
  return {
    severities: selectedSeverities.value,
    crossingLocationIds: selectedCrossings.value.map(
      (crossing) => crossing.locationId,
    ),
  }
})

if (!props.independentContext) useDateRegistry(() => times.value ?? [])

const onlyCoverageLayersAvailable = computed(() => {
  const capabilities = layerCapabilities.value
  if (!capabilities) return false
  return capabilities.onlyGrids ?? true
})

const showChartPanel = computed(
  () => !!(props.locationIds || (props.longitude && props.latitude)),
)

// No room for the map and the time series next to each other
const { width: containerWidth } = useElementSize(useTemplateRef('container'))
const narrow = computed(
  () => containerWidth.value > 0 && containerWidth.value <= 840,
)

const elevation = ref<number | undefined>()
const ensembleSelection = ref<EnsembleSelection | undefined>()
const currentTime = ref<Date>()
const maximized = ref(false)

function onLocationsChange(locationIds: string[]): void {
  if (locationIds.length) {
    openLocationsTimeSeriesDisplay(locationIds)
  } else if (props.longitude && props.latitude) {
    // Opening a coordinates display so do not close time series display
    return
  } else {
    closeTimeSeriesDisplay()
  }
}

function onLayerChange(layerName: string): void {
  if (props.locationIds) {
    emit('navigate', {
      name: 'SpatialDisplayWithLocation',
      params: { layerName, locationIds: props.locationIds },
    })
    return
  }

  if (props.longitude && props.latitude) {
    emit('navigate', {
      name: 'SpatialDisplayWithCoordinates',
      params: {
        layerName,
        latitude: props.latitude,
        longitude: props.longitude,
      },
    })
    return
  }

  emit('navigate', {
    name: 'SpatialDisplay',
    params: {
      layerName,
    },
  })
}

function openLocationsTimeSeriesDisplay(locationIds: string[]) {
  const to = {
    name: 'SpatialDisplayWithLocation',
    params: { locationIds: locationIds.join(',') },
  }
  emit('navigate', to)
}

function onCoordinateClick(latitude: number, longitude: number): void {
  openCoordinatesTimeSeriesDisplay(latitude, longitude)
}

function openCoordinatesTimeSeriesDisplay(latitude: number, longitude: number) {
  if (!onlyCoverageLayersAvailable.value) return

  const _latitude = roundCoordinateToString(latitude)
  const _longitude = roundCoordinateToString(longitude)

  const to = {
    name: 'SpatialDisplayWithCoordinates',
    params: {
      latitude: _latitude,
      longitude: _longitude,
    },
  }
  emit('navigate', to)
}

function closeTimeSeriesDisplay(): void {
  maximized.value = false
  emit('navigate', { name: 'SpatialDisplay' })
}

watch(locations, () => {
  if (
    props.locationIds
      ?.split(',')
      .some((id) => !locations.value?.map((l) => l.locationId).includes(id))
  ) {
    closeTimeSeriesDisplay()
  }
})

watch(
  () => onlyCoverageLayersAvailable.value,
  (onlyCoverage) => {
    if (!onlyCoverage && props.longitude && props.latitude) {
      closeTimeSeriesDisplay()
    }
  },
)
</script>

<style scoped>
.container {
  width: 100%;
  height: 100%;
}
</style>
