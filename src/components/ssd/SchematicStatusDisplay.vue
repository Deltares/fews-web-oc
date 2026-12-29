<template>
  <div class="container">
    <TimeSeriesSplit :open="!!objectId" :selection="objectId">
      <div class="child-container" ref="ssdContainer">
        <SsdComponent
          :src="isWaitingForDates ? undefined : src"
          :key="panelId"
          :mobile="ssdMobile"
          :allowZooming="settings.ssd.zoomEnabled"
          @action="onAction"
          ref="ssdComponent"
        />
        <DateTimeSlider
          v-if="dateTimeSliderEnabled"
          v-model:selectedDate="selectedDateOfSlider"
          v-model:doFollowNow="doFollowNow"
          v-model:requestedDate="requestedDate"
          v-model:busy="isTimeBusy"
          v-model:held="isTimeHeld"
          :dates="dates"
          @playAbandoned="dropPlayedTime"
        />
      </div>
      <!-- With the chart behind the schematic, the buttons of the panel are
           next to the button that shows the chart again -->
      <template #display-actions><DashboardPanelActions /></template>
      <template #time-series="{ windowActions, shown }">
        <div v-if="objectId" class="child-container">
          <SSDTimeSeriesDisplay
            :groupId="groupId"
            :panelId="panelId"
            :objectId="objectId"
            @close="closeTimeSeriesDisplay"
          >
            <template #toolbar-append>
              <TimeSeriesWindowActions
                v-bind="windowActions"
                @close="closeTimeSeriesDisplay"
              />
              <!-- In a dashboard panel: not in the corner, over these buttons -->
              <DashboardPanelActions v-if="shown" />
            </template>
          </SSDTimeSeriesDisplay>
        </div>
      </template>
    </TimeSeriesSplit>
  </div>
</template>

<script setup lang="ts">
import { systemTimeAuthority } from '@/services/system-time'
import type {
  SsdActionResult,
  SsdActionRequest,
} from '@deltares/fews-ssd-requests'
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { useAlertsStore } from '@/stores/alerts.ts'
import { configManager } from '@/services/application-config/index.ts'
import { useSsd, useSsdCapabilities } from '@/services/useSsd/index.ts'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import TimeSeriesSplit from '@/components/timeseries/TimeSeriesSplit.vue'
import TimeSeriesWindowActions from '@/components/timeseries/TimeSeriesWindowActions.vue'
import SsdComponent from '@/components/ssd/SsdComponent.vue'
import { breakpoints } from '@/services/useBreakpoints'
import { refDebounced, useElementSize } from '@vueuse/core'
import {
  getDefaultSettings,
  type ComponentSettings,
} from '@/lib/topology/componentSettings'
import { useDateRegistry } from '@deltares/fews-web-oc-composables'
import {
  hasProvidedSelectedDate,
  useSelectedDate,
} from '@/services/useSelectedDate'
import { useDisplayTime } from '@/services/useDisplayTime'
import DashboardPanelActions from '@/components/dashboard/DashboardPanelActions.vue'
import type { NavigateRoute } from '@/lib/router'
import { convertJSDateToFewsPiParameter, isInDatesRange } from '@/lib/date'
import { getNodeIdFromSelectTopologyNodeActionResult } from '@/lib/ssd/selectTopologyNode'
const SSDTimeSeriesDisplay = defineAsyncComponent(
  () => import('@/components/ssd/SsdTimeSeriesDisplay.vue'),
)

interface Props {
  groupId?: string
  panelId?: string
  objectId?: string
  settings?: ComponentSettings
}

const props = withDefaults(defineProps<Props>(), {
  groupId: '',
  panelId: '',
  objectId: '',
  settings: () => getDefaultSettings(),
})

interface SsdActionEventPayload {
  objectId: string
  panelId: string
  results: SsdActionResult[]
}

interface Emits {
  navigate: [to: NavigateRoute]
  dashboardAction: [result: SsdActionResult]
}
const emit = defineEmits<Emits>()

const sliderDebounceInterval = 500

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const alertsStore = useAlertsStore()

const ssdComponent = ref<InstanceType<typeof SsdComponent> | null>(null)
const ssdContainer = ref<HTMLElement | null>(null)

const { capabilities, dates, error } = useSsdCapabilities(
  baseUrl,
  () => props.panelId,
)
useDateRegistry(dates)

// A display with a time slider of its own starts at the time of the URL
const {
  selectedDate: selectedDateOfSlider,
  doFollowNow,
  requestedDate,
  isBusy: isTimeBusy,
  isHeld: isTimeHeld,
  dropPlayedTime,
  goToNearest,
} = useDisplayTime(!hasProvidedSelectedDate(), systemTimeAuthority.now())
const { selectedDate, dateTimeSliderEnabled } =
  useSelectedDate(selectedDateOfSlider)

// Only with its dates the display can tell what to load for a chosen time.
// Until then it would load its latest state first.
const isWaitingForDates = ref(!doFollowNow.value)
watch(dates, goToNearest)
watch([capabilities, error], () => (isWaitingForDates.value = false), {
  flush: 'post',
})

const selectedDateString = computed(() => {
  const isInvalidDate =
    !selectedDate.value || Number.isNaN(selectedDate.value.getTime())
  const isOutOfRange = !isInDatesRange(selectedDate.value, dates.value)

  if (isInvalidDate || isOutOfRange) {
    // Use epoch date as a fallback as no date leads to most recent ssd
    return convertJSDateToFewsPiParameter(new Date(0))
  }

  return convertJSDateToFewsPiParameter(selectedDate.value)
})

// Debounce the selected date string from the slider input,
// so we do not send hundreds of requests when dragging the slider around.
const debouncedDateString = refDebounced(selectedDateString, () =>
  isWaitingForDates.value ? 0 : sliderDebounceInterval,
)

const { src } = useSsd(
  baseUrl,
  () => props.panelId,
  () => debouncedDateString.value,
)

const { width: ssdContainerWidth } = useElementSize(ssdContainer)
const ssdMobile = computed(() => {
  return ssdContainerWidth.value < breakpoints.md
})
watch(ssdContainerWidth, () => {
  ssdComponent.value?.resize()
})

function onAction(event: CustomEvent<SsdActionEventPayload>): void {
  const { panelId, objectId, results } = event.detail
  if (results.length === 0) {
    console.warn(
      'SSD GetAction returned empty results; no click action can be executed.',
      event.detail,
    )
    return
  }

  const result = results[0]
  const request = result.requests?.[0]

  const nodeIdFromAction = getNodeIdFromSelectTopologyNodeActionResult(result)
  if (nodeIdFromAction) {
    navigateToTopologyNodeById(nodeIdFromAction)
    return
  }

  switch (result.type) {
    case 'PDF':
      if (request) globalThis.open(new URL(request.request))
      break
    case 'SSD':
      if (request) switchPanel(request)
      break
    case 'URL':
      if (request) globalThis.open(new URL(request.request))
      break
    case 'PI':
      openTimeSeriesDisplay(panelId, objectId)
      break
    case 'WEBOC_DASHBOARD':
      emit('dashboardAction', result)
      break
    default:
      alertsStore.addAlert({
        type: 'error',
        message: `Action '${result.type}' not supported yet.`,
      })
  }
}

function navigateToTopologyNodeById(nodeId: string): void {
  const to = {
    name: 'TopologyDisplay',
    params: { nodeId: [nodeId] },
  }
  emit('navigate', to)
}

function switchPanel(request: SsdActionRequest): void {
  if (!capabilities.value) return

  // We want to use the URL web API to parse the query parameters of the relative URL specified in
  // the request; we are not actually using it as a URL. Hence, we use a random base URL.
  const url = new URL(request.request, 'https://www.example.com')
  const panelId = url.searchParams.get('ssd')
  if (!panelId) return

  // Find the display group that contains this panel.
  const group = capabilities.value.displayGroups.find((cur) => {
    return cur.displayPanels.some((panel) => panel.name === panelId)
  })
  const groupId = group?.name
  if (!groupId) return

  const to = {
    name: 'SchematicStatusDisplay',
    params: { groupId, panelId },
  }
  emit('navigate', to)
}

function openTimeSeriesDisplay(panelId: string, objectId: string) {
  const to = {
    name: 'SSDTimeSeriesDisplay',
    params: { groupId: props.groupId, panelId, objectId },
  }
  emit('navigate', to)
}

function closeTimeSeriesDisplay(): void {
  const to = {
    name: 'SchematicStatusDisplay',
    params: { groupId: props.groupId, panelId: props.panelId },
  }
  emit('navigate', to)
}
</script>

<style scoped>
.container {
  width: 100%;
  height: 100%;
}

.child-container {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
}
</style>
