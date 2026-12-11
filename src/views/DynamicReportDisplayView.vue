<template>
  <div class="d-flex flex-column h-100 w-100">
    <DynamicReportWorkspace
      :html="reportHtml"
      :display-id="topologyNode?.dynamicReportDisplay?.id"
      :location-id="filter.locationId"
      :time="filter.time"
      :initial-node-id="topologyNode?.id"
      :settings="settings"
      :can-edit="!isLoading && isReady && !error"
      :show-export="
        settings.report.downloadReport && !!topologyNode?.dynamicReportDisplay
      "
      class="flex-1-1 dynamic-report-workspace"
    >
      <template
        v-if="locations.length || settings.report.downloadReport"
        #toolbar-start
      >
        <v-autocomplete
          v-if="locations.length > 1"
          v-model="selectedLocation"
          :items="locations"
          item-title="name"
          item-value="id"
          return-object
          :filter-keys="['title', 'value']"
          :custom-filter="filterLocation"
          :aria-label="t('search.searchForLocations')"
          density="compact"
          variant="plain"
          hide-details
          menu-icon="mdi-chevron-down"
          min-width="200"
          width="max-content"
          max-width="100%"
          class="location-select ms-1 flex-grow-0"
          :menu-props="{ width: 360 }"
          :list-props="{ density: 'compact' }"
        />
        <span v-else-if="locations.length" class="mx-5">{{
          selectedLocation?.name
        }}</span>
      </template>
      <template #empty>
        <span v-if="error" class="mx-auto mt-2">{{
          t('reports.loadFailed')
        }}</span>
        <span v-else-if="isReady" class="mx-auto mt-2">{{
          t('reports.noReportAvailable')
        }}</span>
      </template>
    </DynamicReportWorkspace>
    <DateTimeSlider
      v-if="dateTimeSliderEnabled && times?.length"
      v-model:selectedDate="selectedDateOfSlider"
      :dates="times"
      :hide-speed-controls="mobile"
      class="flex-shrink-0"
    >
      <template #below-track>
        <DateTimeSliderValues
          :values="maxValuesTimeSeries ?? []"
          :colour-scale="null"
          height="6px"
          class="mb-1"
          style="margin-top: -7px"
        />
      </template>
    </DateTimeSlider>
  </div>
</template>

<script setup lang="ts">
import {
  type DynamicReportDisplayCapabilitiesResponse,
  type TopologyNode,
  isDimensionWithPeriod,
} from '@deltares/fews-pi-requests'
import { computed, ref, watch } from 'vue'
import { configManager } from '@/services/application-config'
import {
  type ComponentSettings,
  getDefaultSettings,
} from '@/lib/topology/componentSettings'
import DynamicReportWorkspace from '@/components/reports/DynamicReportWorkspace.vue'
import { useDynamicReport } from '@/services/useDynamicReport'
import DateTimeSliderValues from '@/components/general/DateTimeSliderValues.vue'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import { useBreakpoints } from '@/services/useBreakpoints'
import { TimeSeriesData } from '@/lib/timeseries/types/SeriesData'
import { toDateArray } from '@/lib/date'
import { useSelectedDate } from '@/services/useSelectedDate'
import { useDateRegistry } from '@deltares/fews-web-oc-composables'
import { useI18n } from 'vue-i18n'
type SelectableLocation = NonNullable<
  DynamicReportDisplayCapabilitiesResponse['dynamicReportDisplayCapabilities']['selectableLocations']
>[number]

interface Props {
  topologyNode?: TopologyNode
  settings?: ComponentSettings
}

const props = withDefaults(defineProps<Props>(), {
  settings: () => getDefaultSettings(),
})

const { t } = useI18n()
const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const selectedLocation = ref<SelectableLocation>()
const selectedDateOfSlider = ref<Date | undefined>(undefined)
const { selectedDate, dateTimeSliderEnabled } =
  useSelectedDate(selectedDateOfSlider)

const filter = computed(() => {
  const date = selectedDate.value
  const time =
    date && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined
  return {
    locationId: selectedLocation.value?.id,
    time,
  }
})

const { reportHtml, capabilities, isReady, isLoading, error } =
  useDynamicReport(
    baseUrl,
    () => props.topologyNode?.dynamicReportDisplay?.id,
    filter,
  )

const locations = computed(() => {
  return capabilities.value?.selectableLocations ?? []
})

function filterLocation(value: string, query: string) {
  return value.toLowerCase().includes(query.trim().toLowerCase())
}

const times = computed(() => {
  if (!dateTimeSliderEnabled.value) return []
  const dimension = capabilities.value?.dimension
  if (!dimension) return []
  if (isDimensionWithPeriod(dimension)) return toDateArray(dimension.period)
})

useDateRegistry(() => times.value ?? [])

const maxValuesTimeSeries = ref<TimeSeriesData[]>([])

watch(locations, (newLocations) => {
  if (!newLocations.some((loc) => loc.id === selectedLocation.value?.id)) {
    selectedLocation.value = newLocations[0]
  }
})

const { mobile } = useBreakpoints()
</script>

<style scoped>
/* Let the report scroll instead of pushing the time slider out of view */
.dynamic-report-workspace {
  min-height: 0;
}

.location-select :deep(.v-field) {
  border-radius: 4px;
  padding-inline: 8px;
}

.location-select :deep(.v-field:hover),
.location-select :deep(.v-field--focused) {
  background: rgba(var(--v-theme-on-surface), var(--v-hover-opacity));
}

.location-select :deep(.v-field__input) {
  min-height: 36px;
  padding-block: 0;
}

.location-select :deep(.v-autocomplete__selection) {
  max-width: 100%;
}

.location-select :deep(.v-field__append-inner) {
  align-items: center;
  padding-top: 0;
}
</style>
