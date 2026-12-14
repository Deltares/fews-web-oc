<template>
  <div class="container" ref="container">
    <div
      class="child-container map-container flex-column d-flex"
      :class="{ 'force-hide': maximized, 'has-chart': showChartPanel }"
    >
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
    <div v-if="showChartPanel" class="child-container flex-column d-flex">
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
          <v-btn
            size="small"
            class="maximize-button"
            :icon="maximized ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
            @click="maximized = !maximized"
          />
          <v-btn
            size="small"
            icon="mdi-close"
            @click="closeTimeSeriesDisplay"
          />
        </template>
      </SpatialTimeSeriesDisplay>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import SpatialDisplayComponent from '@/components/spatialdisplay/SpatialDisplayComponent.vue'
import { configManager } from '@/services/application-config'
import { useWmsLayerCapabilities } from '@/services/useWms'
import type { TopologyNode, Location } from '@deltares/fews-pi-requests'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useFilterLocations } from '@/services/useFilterLocations'
import { useLayerLocations } from '@/services/useLayerLocations'
import { isLocationLayer } from '@/services/useLayerLocationValues'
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

const { locations: filterLocations, geojson: filterGeojson } =
  useFilterLocations(baseUrl, filterIds, filterOptions)
// Without a topology node there are no filter locations. For a layer with
// location series (e.g. polygons), use the locations of the layer instead, so
// they can be clicked to show their time series.
const useLayerLocationsFallback = computed(
  () =>
    filterIds.value.length === 0 && isLocationLayer(layerCapabilities.value),
)
const { locations: layerLocations, geojson: layerGeojson } = useLayerLocations(
  baseUrl,
  () => (useLayerLocationsFallback.value ? props.layerName : undefined),
  filterOptions,
)
const locations = computed(() =>
  useLayerLocationsFallback.value
    ? layerLocations.value
    : filterLocations.value,
)
const geojson = computed(() =>
  useLayerLocationsFallback.value ? layerGeojson.value : filterGeojson.value,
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

const showChartPanel = computed(() => {
  return props.locationIds || (props.longitude && props.latitude)
})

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
  display: flex;
  width: 100%;
  height: 100%;
  container-type: inline-size;
  container-name: spatial-display;
}

.child-container {
  position: relative;
  width: 50%;
  max-width: 100%;
  flex: 1 1 0px;
}

@container spatial-display (max-width: 840px) {
  .map-container.has-chart {
    display: none;
  }
  .maximize-button {
    display: none;
  }
}

.map-container.force-hide {
  display: none;
}
</style>
