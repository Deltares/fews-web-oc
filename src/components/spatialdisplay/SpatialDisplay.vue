<template>
  <div class="container">
    <TimeSeriesSplit
      :open="showChartPanel"
      :selection="[locationIds, latitude, longitude].join()"
      is-map
    >
      <template #default="{ covered }">
        <div class="weboc-pane tw:relative tw:flex tw:h-full tw:flex-col">
          <SpatialDisplayComponent
            ref="spatialDisplay"
            :layer-name="props.layerName"
            :location-ids="props.locationIds"
            :latitude="props.latitude"
            :longitude="props.longitude"
            :group-id="groupId"
            v-model:task-run-id="chosenRunId"
            :missing-run="missingRun"
            :locations="thresholdLocations"
            :geojson="thresholdGeojson"
            :location-threshold-filter="locationThresholdFilter"
            :threshold-key="thresholdKey"
            :shown-location="shownLocation"
            @changeLocationIds="onLocationsChange"
            @locations-drawn="setDrawnLocations"
            @changeLayer="onLayerChange"
            :layer-capabilities="layerCapabilities"
            :layer-state="layerState"
            :is-layer-requested="loading"
            :expects-layer="!!topologyNode?.gridDisplaySelection"
            :node-id="topologyNode?.id"
            @retry-layer="refreshLayer"
            :bounding-box="boundingBox"
            :times="times"
            :settings="settings.map"
            :independent-context="independentContext"
            :report-time="reportTime"
            :hide-panel-actions="covered"
            v-model:elevation="elevation"
            @update:ensemble-selection="ensembleSelection = $event"
            @update:current-time="currentTime = $event"
            @coordinate-click="onCoordinateClick"
          >
            <template #map><slot name="map" /></template>
            <template #after-date><slot name="after-date" /></template>
          </SpatialDisplayComponent>
        </div>
      </template>
      <template #time-series="{ windowActions, covers }">
        <div
          v-if="showChartPanel"
          class="weboc-pane tw:relative tw:flex tw:h-full tw:flex-col"
        >
          <SpatialTimeSeriesDisplay
            :layerName="layerName"
            :locationIds="locationIds"
            :locationFilterId="locationFilterId"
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
              <TimeSeriesWindowActions
                v-bind="windowActions"
                @close="closeTimeSeriesDisplay"
              />
              <!-- In a dashboard panel, while the chart has taken the place
                   of the map and its buttons -->
              <DashboardPanelActions v-if="covers" />
            </template>
          </SpatialTimeSeriesDisplay>
        </div>
      </template>
    </TimeSeriesSplit>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import DashboardPanelActions from '@/components/dashboard/DashboardPanelActions.vue'
import TimeSeriesSplit from '@/components/timeseries/TimeSeriesSplit.vue'
import TimeSeriesWindowActions from '@/components/timeseries/TimeSeriesWindowActions.vue'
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
import { useRegisterDashboardMap } from '@/services/useDashboardMap'
import type { NavigateRoute } from '@/lib/router'
import type { ScreenshotState } from '@/lib/dynamic-report/screenshotDialog'
import type { EnsembleSelection } from '@/lib/ensemble'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import { useMapThresholds } from '@/services/useMapThresholds'
import { useRunOfMap } from '@/services/useRunOfMap'
import { useThresholdKey } from '@/services/useThresholdKey'
import { useLocationNamesStore } from '@/stores/locationNames'
import { useTaskRunsStore } from '@/stores/taskRuns'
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
  reportTime?: Date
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
  getScreenshotState: (): ScreenshotState | undefined => {
    const state = spatialDisplay.value?.getScreenshotState()
    // The request for the layer is done, but there is no layer to describe
    const hasFailed =
      !loading.value && state?.blocker === 'loading' && !state.context
    return hasFailed ? { blocker: 'failed' } : state
  },
})

const taskRunsStore = useTaskRunsStore()
// A map for a report does not follow the page behind it
const chosenRunId = ref(
  props.independentContext ? undefined : taskRunsStore.mapRunId,
)
// A pick stays for the next layer. The current run of this layer is not that of
// the next one, so without a pick the map follows the current run there
watch(
  () => props.layerName,
  () => {
    const id = chosenRunId.value
    const isPick = id !== undefined && taskRunsStore.pickedIds.includes(id)
    if (props.independentContext || !isPick) chosenRunId.value = undefined
  },
)
const {
  shownId: taskRunId,
  missingRun,
  noteAnswer,
} = useRunOfMap(chosenRunId, () => props.layerName)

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
const {
  layerCapabilities,
  times,
  loading,
  state: layerState,
  refresh: refreshLayer,
  answer: layerAnswer,
} = useWmsLayerCapabilities(
  baseUrl,
  () => (missingRun.value?.reason === 'loading' ? undefined : props.layerName),
  taskRunId,
  !props.independentContext,
)
watch(layerAnswer, (answer) => answer && noteAnswer(answer), { flush: 'sync' })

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

const {
  locations,
  geojson,
  isLoading: isLoadingLocations,
  error: locationsError,
  answeredAt: locationsAnsweredAt,
  refresh: refreshLocations,
  getFilterId,
} = useFilterLocations(baseUrl, filterIds, filterOptions)
watch(locations, (newLocations) => {
  locationNamesStore.addLocationNames(newLocations ?? [])
})

// An id of the overview is not always one that the filters have
const locationFilterId = computed(() => {
  const locationId = props.locationIds?.split(',')[0]
  return locationId && locations.value.length > 0
    ? getFilterId(locationId)
    : undefined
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

// Those of a dashboard only explain: none of its maps follows the level filter
const followsLevels = !props.independentContext && !useDashboardPanel()
const {
  geojson: thresholdGeojson,
  locations: thresholdLocations,
  thresholdFilter: locationThresholdFilter,
  shownLocation,
  setDrawnLocations,
} = useMapThresholds({
  geojson,
  isLoading: () => isLoadingLocations.value,
  hasFailed: () => !!locationsError.value,
  answeredAt: () => locationsAnsweredAt?.value ?? new Map(),
  // A map for a report follows neither the overview nor its level filter
  nodeId: () => (props.independentContext ? undefined : props.topologyNode?.id),
  followsLevels,
  refreshLocations: () => refreshLocations(),
})
const thresholdKey = useThresholdKey({
  geojson: thresholdGeojson,
  nodeId: () => props.topologyNode?.id,
  followsLevels,
})
if (!props.independentContext) {
  useDateRegistry(() => times.value ?? [])
  useRegisterDashboardMap(() => props.topologyNode?.id)
}

const onlyCoverageLayersAvailable = computed(() => {
  const capabilities = layerCapabilities.value
  if (!capabilities) return false
  return capabilities.onlyGrids ?? true
})

const showChartPanel = computed(
  () => !!(props.locationIds || (props.longitude && props.latitude)),
)

const elevation = ref<number | undefined>()
const ensembleSelection = ref<EnsembleSelection | undefined>()
const currentTime = ref<Date>()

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
  emit('navigate', { name: 'SpatialDisplay' })
}

watch(locations, (current, previous) => {
  const ids = new Set(current?.map((l) => l.locationId))
  const before = new Set(previous?.map((l) => l.locationId))
  // A selection FEWS did not list before either, as an id of the overview can
  // be, stays open when the same locations are loaded again
  if (
    props.locationIds
      ?.split(',')
      .some((id) => !ids.has(id) && !(before.size && !before.has(id)))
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
