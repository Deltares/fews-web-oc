<template>
  <div class="container" ref="container">
    <TimeSeriesSplit :open="!!objectId" :expanded="hideSSD">
      <div class="child-container" ref="ssdContainer">
        <SsdComponent
          :src="src"
          :key="panelId"
          :mobile="ssdMobile"
          :allowZooming="settings.ssd.zoomEnabled"
          @action="onAction"
          ref="ssdComponent"
        />
        <DateTimeSlider
          v-if="dateTimeSliderEnabled"
          v-model:selectedDate="selectedDateOfSlider"
          :dates="dates"
          :hide-speed-controls="mobile"
        />
      </div>
      <template #time-series>
        <div v-if="objectId" class="child-container">
          <SSDTimeSeriesDisplay
            :groupId="groupId"
            :panelId="panelId"
            :objectId="objectId"
            @close="closeTimeSeriesDisplay"
          >
            <template #toolbar-append>
              <UiIconButton
                v-if="!mobile"
                size="sm"
                :label="maximized ? 'Restore' : 'Maximize'"
                :icon="maximized ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
                @click="maximized = !maximized"
              />
              <UiIconButton
                size="sm"
                icon="mdi-close"
                label="Close"
                @click="closeTimeSeriesDisplay"
              />
            </template>
          </SSDTimeSeriesDisplay>
        </div>
      </template>
    </TimeSeriesSplit>
  </div>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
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
import SsdComponent from '@/components/ssd/SsdComponent.vue'
import { breakpoints } from '@/services/useBreakpoints'
import { refDebounced, useElementSize } from '@vueuse/core'
import {
  getDefaultSettings,
  type ComponentSettings,
} from '@/lib/topology/componentSettings'
import { useDateRegistry } from '@deltares/fews-web-oc-composables'
import { useSelectedDate } from '@/services/useSelectedDate'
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
const container = ref<HTMLElement | null>(null)
const ssdContainer = ref<HTMLElement | null>(null)

const { capabilities, dates } = useSsdCapabilities(baseUrl, () => props.panelId)
useDateRegistry(dates)

const selectedDateOfSlider = ref<Date>(new Date())
const { selectedDate, dateTimeSliderEnabled } =
  useSelectedDate(selectedDateOfSlider)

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
const debouncedDateString = refDebounced(
  selectedDateString,
  sliderDebounceInterval,
)

const { src } = useSsd(
  baseUrl,
  () => props.panelId,
  () => debouncedDateString.value,
)

const maximized = ref(false)

const { width: containerWidth } = useElementSize(container)
const mobile = computed(() => {
  return containerWidth.value < breakpoints.md
})

const hideSSD = computed(() => {
  return maximized.value || (mobile.value && props.objectId !== '')
})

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
  maximized.value = false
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
