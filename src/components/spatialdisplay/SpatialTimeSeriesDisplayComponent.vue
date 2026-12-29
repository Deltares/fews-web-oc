<template>
  <div class="tw:flex tw:flex-col tw:size-full">
    <div class="tw:flex tw:flex-[1_1_100%] tw:h-full">
      <TimeSeriesWindowComponent
        :displayConfig="displayConfig"
        :elevationChartDisplayconfig="elevationChartDisplayconfig"
        :brushChartConfig="brushChartConfig"
        :disable-thinning="disableThinning"
        :currentTime="currentTime"
        :filter="filter"
        :settings="settings.charts"
        :informationContent="tooltip"
        :dynamicReport="dynamicReport"
        :report-settings="settings"
        :report-node-id="reportNodeId"
        :downloadReport="settings.report.downloadReport"
      >
        <template #toolbar-append>
          <slot name="toolbar-append" />
        </template>
      </TimeSeriesWindowComponent>
    </div>
  </div>
</template>

<script setup lang="ts">
import { configManager } from '@/services/application-config'
import TimeSeriesWindowComponent from '@/components/timeseries/TimeSeriesWindowComponent.vue'
import { useDisplayConfigFilter } from '@/services/useDisplayConfig'
import type {
  FilterActionsFilter,
  LocationsTooltipFilter,
  TimeSeriesGridActionsFilter,
} from '@deltares/fews-pi-requests'
import { computed } from 'vue'
import { useFilterAfterPicks } from '@/services/usePickedRuns'
import { useLocationTooltip } from '@/services/useLocationTooltip'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { useTaskRunsStore } from '@/stores/taskRuns'
import {
  getDynamicReportPanelConfig,
  useDynamicReportCapabilities,
} from '@/services/useDynamicReport'

interface Props {
  brushFilter?: FilterActionsFilter | TimeSeriesGridActionsFilter
  disableThinning?: boolean
  filter?: FilterActionsFilter | TimeSeriesGridActionsFilter
  elevationChartFilter?: TimeSeriesGridActionsFilter
  locationsTooltipFilter?: LocationsTooltipFilter
  dynamicReportDisplayId?: string
  dynamicReportLocationIds?: string[]
  reportNodeId?: string
  currentTime?: Date
  settings: ComponentSettings
  hideFullscreenButton?: boolean
}

const taskRunsStore = useTaskRunsStore()

const props = defineProps<Props>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

const filter = computed(() => props.filter)
const {
  displayConfig,
  scalar1DDisplayConfig,
  hasFailed: hasDisplayFailed,
} = useDisplayConfigFilter(
  baseUrl,
  useFilterAfterPicks(filter),
  () => taskRunsStore.selectedTaskRunIds,
)
const { displayConfig: elevationChartDisplayconfigFromGrid } =
  useDisplayConfigFilter(
    baseUrl,
    useFilterAfterPicks(() => props.elevationChartFilter ?? {}),
    () => taskRunsStore.selectedTaskRunIds,
    'profile',
  )

const elevationChartDisplayconfig = computed(
  () =>
    scalar1DDisplayConfig?.value ?? elevationChartDisplayconfigFromGrid.value,
)

const { displayConfig: brushChartConfig } = useDisplayConfigFilter(
  baseUrl,
  useFilterAfterPicks(() => props.brushFilter ?? {}),
  () => taskRunsStore.selectedTaskRunIds,
  'overview',
  hasDisplayFailed,
)

const { tooltip } = useLocationTooltip({
  filter: () => props.locationsTooltipFilter,
})

const { capabilities: dynamicReportCapabilities } =
  useDynamicReportCapabilities(baseUrl, () => props.dynamicReportDisplayId)

const dynamicReport = computed(() =>
  getDynamicReportPanelConfig(
    props.dynamicReportDisplayId,
    dynamicReportCapabilities.value,
    props.dynamicReportLocationIds ?? [],
  ),
)
</script>
