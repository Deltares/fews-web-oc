<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full">
    <DynamicReportWorkspace
      :html="reportHtml"
      :display-id="topologyNode?.dynamicReportDisplay?.id"
      :location-id="filter.locationId"
      :location-name="selectedLocation?.name"
      :time="hasTimeDimension ? filter.time : undefined"
      :initial-node-id="topologyNode?.id"
      :settings="settings"
      :can-edit="!isLoading && isReady && !error"
      :show-export="
        settings.report.downloadReport && !!topologyNode?.dynamicReportDisplay
      "
      class="tw:min-h-0 tw:flex-1"
    >
      <template
        v-if="locations.length || settings.report.downloadReport || panel"
        #toolbar-start="{ showsReportTime }"
      >
        <!-- Before the buttons of the workspace, which come first in its
             toolbar. The workspace says for which time a report with edits
             is; the title does not say it again. -->
        <div v-if="panel" class="dynamic-report__panel-title">
          <DashboardPanelTitle
            :valid-time="showsReportTime ? undefined : reportTime"
            collapsible
          />
        </div>
        <PanelRowPart
          v-if="locations.length > 1"
          part="selection"
          :entries="[
            {
              id: 'location',
              name: t('dynamicReport.location'),
              icon: 'mdi-map-marker',
              choices: locations.map(({ id, name }) => ({
                value: id,
                name,
                keywords: [id],
              })),
              chosen: selectedLocation?.id,
              choose: selectLocation,
            },
          ]"
        >
          <UiAutocomplete
            :aria-label="t('search.searchForLocations')"
            class="tw:min-w-[200px] tw:max-w-full"
            :model-value="selectedLocation?.id"
            :items="
              locations.map((loc) => ({
                value: loc.id,
                label: loc.name,
                keywords: [loc.id],
              }))
            "
            @update:model-value="selectLocation"
          />
        </PanelRowPart>
        <PanelRowPart
          v-else-if="locations.length"
          part="selection"
          :entries="[
            {
              id: 'location',
              name: selectedLocation?.name ?? '',
              icon: 'mdi-map-marker',
            },
          ]"
          :keep="KEEP_NAME_PX"
        >
          <span
            :class="panel ? 'tw:truncate tw:px-2' : 'tw:mx-5'"
            :title="panel ? selectedLocation?.name : undefined"
            >{{ selectedLocation?.name }}</span
          >
        </PanelRowPart>
      </template>
      <template v-if="panel" #toolbar-end>
        <DashboardPanelActions />
      </template>
      <template #empty>
        <span v-if="error" class="tw:mx-auto tw:mt-2">{{
          t('reports.loadFailed')
        }}</span>
        <span v-else-if="isReady" class="tw:mx-auto tw:mt-2">{{
          t('reports.noReportAvailable')
        }}</span>
      </template>
    </DynamicReportWorkspace>
    <DateTimeSlider
      v-if="dateTimeSliderEnabled && times?.length"
      v-model:selectedDate="selectedDateOfSlider"
      v-model:doFollowNow="doFollowNow"
      v-model:requestedDate="requestedDate"
      v-model:busy="isTimeBusy"
      v-model:held="isTimeHeld"
      :dates="times"
      @playAbandoned="dropPlayedTime"
    >
      <template #below-track>
        <DateTimeSliderValues
          :values="maxValuesTimeSeries ?? []"
          :colour-scale="null"
          height="6px"
          class="tw:mb-1"
          style="margin-top: -7px"
        />
      </template>
    </DateTimeSlider>
  </div>
</template>

<script setup lang="ts">
import type { UiSelectValue } from '@/components/ui/select/UiSelect.vue'
import UiAutocomplete from '@/components/ui/select/UiAutocomplete.vue'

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
import { TimeSeriesData } from '@/lib/timeseries/types/SeriesData'
import { toDateArray } from '@/lib/date'
import {
  hasProvidedSelectedDate,
  useSelectedDate,
} from '@/services/useSelectedDate'
import { useDisplayTime } from '@/services/useDisplayTime'
import { useDateRegistry } from '@deltares/fews-web-oc-composables'
import { useI18n } from 'vue-i18n'
import DashboardPanelTitle from '@/components/dashboard/DashboardPanelTitle.vue'
import DashboardPanelActions from '@/components/dashboard/DashboardPanelActions.vue'
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import { KEEP_NAME_PX } from '@/services/usePanelRow'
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
function selectLocation(id: UiSelectValue | undefined) {
  selectedLocation.value = locations.value.find((loc) => loc.id === id)
}
const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const selectedLocation = ref<SelectableLocation>()
// A report with a time slider of its own starts at the time of the URL
const {
  selectedDate: selectedDateOfSlider,
  doFollowNow,
  requestedDate,
  isBusy: isTimeBusy,
  isHeld: isTimeHeld,
  dropPlayedTime,
  goToNearest,
} = useDisplayTime(!hasProvidedSelectedDate())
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

// Another time does not make another report without this dimension
const hasTimeDimension = computed(
  () => capabilities.value?.dimension?.name === 'time',
)

// The time of the report that is shown, not of the one that is loading. A
// report without a time dimension is not for a time.
const panel = useDashboardPanel()
const reportTime = ref<Date>()
watch([reportHtml, isLoading], ([html, loading]) => {
  if (loading) return
  const time = filter.value.time
  reportTime.value =
    html && time && hasTimeDimension.value ? new Date(time) : undefined
})

const locations = computed(() => {
  return capabilities.value?.selectableLocations ?? []
})

const times = computed(() => {
  if (!dateTimeSliderEnabled.value) return []
  const dimension = capabilities.value?.dimension
  if (!dimension) return []
  if (isDimensionWithPeriod(dimension)) return toDateArray(dimension.period)
})

useDateRegistry(() => times.value ?? [])
// Before the report is asked for, which happens when its times are known
watch(times, goToNearest, { flush: 'sync' })

const maxValuesTimeSeries = ref<TimeSeriesData[]>([])

watch(locations, (newLocations) => {
  if (!newLocations.some((loc) => loc.id === selectedLocation.value?.id)) {
    selectedLocation.value = newLocations[0]
  }
})
</script>

<style scoped>
/* Parts of the toolbar, before the buttons of the workspace */
.dynamic-report__panel-title {
  display: contents;
}

.dynamic-report__panel-title > :deep(*) {
  order: -1;
}
</style>
