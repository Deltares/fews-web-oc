<template>
  <div class="container">
    <TimeSeriesSplit :open="!!objectId" :selection="objectId">
      <div class="child-container" ref="ssdContainer">
        <div class="drawing" ref="drawingArea" tabindex="-1">
          <SsdStatusLine
            ref="statusLine"
            :status="status"
            :isRetrying="isRetrying"
            :quiet="isAnyTimeBusy"
            @retry="retry"
          />
          <SsdComponent
            :src="askedSrc"
            :key="panelId"
            :mobile="ssdMobile"
            :allowZooming="settings.ssd.zoomEnabled"
            :isLoading="isLoading"
            :isTimeBusy="isAnyTimeBusy"
            :isLive="isLive"
            :lineHeight="lineHeight"
            @load="onLoad"
            @loadError="onLoadError"
            @action="onAction"
            @actionFailed="onActionFailed"
            ref="ssdComponent"
          />
        </div>
        <DateTimeSlider
          v-if="dateTimeSliderEnabled"
          v-model:selectedDate="selectedDateOfSlider"
          v-model:doFollowNow="doFollowNow"
          v-model:requestedDate="requestedDate"
          v-model:busy="isTimeBusy"
          v-model:held="isTimeHeld"
          :dates="dates"
          :isLoading="isLoading"
          :pictureDate="drawnTime"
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
import {
  ref,
  computed,
  watch,
  defineAsyncComponent,
  onScopeDispose,
  useTemplateRef,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useAlertsStore } from '@/stores/alerts.ts'
import { configManager } from '@/services/application-config/index.ts'
import { useSsd, useSsdCapabilities } from '@/services/useSsd/index.ts'
import { useSsdDrawing } from '@/services/useSsdDrawing'
import { useRefreshCoordinator } from '@/services/useRefreshCoordinator'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import TimeSeriesSplit from '@/components/timeseries/TimeSeriesSplit.vue'
import TimeSeriesWindowActions from '@/components/timeseries/TimeSeriesWindowActions.vue'
import SsdComponent, {
  type SsdActionEventPayload,
} from '@/components/ssd/SsdComponent.vue'
import SsdStatusLine from '@/components/ssd/SsdStatusLine.vue'
import { breakpoints } from '@/services/useBreakpoints'
import {
  useDocumentVisibility,
  useElementSize,
  useElementVisibility,
} from '@vueuse/core'
import {
  getDefaultSettings,
  type ComponentSettings,
} from '@/lib/topology/componentSettings'
import { useDateRegistry } from '@deltares/fews-web-oc-composables'
import {
  hasProvidedSelectedDate,
  useIsProvidedDateBusy,
  useIsProvidedDateFollowingNow,
  useSelectedDate,
} from '@/services/useSelectedDate'
import { useDisplayTime } from '@/services/useDisplayTime'
import DashboardPanelActions from '@/components/dashboard/DashboardPanelActions.vue'
import type { NavigateRoute } from '@/lib/router'
import { convertJSDateToFewsPiParameter } from '@/lib/date'
import {
  getDrawingStatus,
  getDrawingTime,
  getOutsideTime,
  LATEST_TIME,
} from '@/lib/ssd/drawingStatus'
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

interface Emits {
  navigate: [to: NavigateRoute]
  dashboardAction: [result: SsdActionResult]
}
const emit = defineEmits<Emits>()

/** So long a display that follows now waits for its dates */
const MAX_WAIT_FOR_DATES_MS = 1000

const { t } = useI18n()
const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const alertsStore = useAlertsStore()

const ssdComponent = ref<InstanceType<typeof SsdComponent> | null>(null)
const ssdContainer = ref<HTMLElement | null>(null)

const {
  capabilities,
  dates,
  error,
  reload: reloadList,
} = useSsdCapabilities(baseUrl, () => props.panelId)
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

watch(dates, goToNearest)

const isProvidedDateBusy = useIsProvidedDateBusy()
const isAnyTimeBusy = computed(
  () => isTimeBusy.value || isProvidedDateBusy.value,
)

// The slider can be that of the dashboard
const isProvidedDateFollowingNow = useIsProvidedDateFollowingNow()
const isFollowingNow = computed(() =>
  dateTimeSliderEnabled.value
    ? doFollowNow.value
    : isProvidedDateFollowingNow.value,
)

// Only with its dates the display can tell what to load for the time. Until
// then it would load its latest state first, which is wrong for a chosen time
// and double for now. A list that does not come does not hold up now.
const isTooLate = ref(false)
const waitTimer = setTimeout(
  () => (isTooLate.value = true),
  MAX_WAIT_FOR_DATES_MS,
)
onScopeDispose(() => clearTimeout(waitTimer))
const isWaitingForDates = computed(() => {
  if (capabilities.value || error.value) {
    // The slider is about to go to one of the dates
    return dates.value.length > 0 && !selectedDate.value
  }
  const isTimeChosen = selectedDate.value !== undefined && !isFollowingNow.value
  return isTimeChosen || !isTooLate.value
})

const outsideTime = computed(() =>
  getOutsideTime(selectedDate.value, dates.value),
)
const selectedDateString = computed(() => {
  const date = selectedDate.value
  const hasDrawing =
    date &&
    !Number.isNaN(date.getTime()) &&
    dates.value.length > 0 &&
    !outsideTime.value
  // FEWS has nothing before this time, and answers with the latest drawing
  return hasDrawing ? convertJSDateToFewsPiParameter(date) : LATEST_TIME
})

const { src } = useSsd(baseUrl, () => props.panelId, selectedDateString)
const wantedSrc = computed(() =>
  isWaitingForDates.value || !props.panelId ? undefined : src.value,
)

const drawingArea = useTemplateRef('drawingArea')
const panel = useDashboardPanel()
const pageVisibility = useDocumentVisibility()
const isInView = useElementVisibility(drawingArea, { initialValue: true })
/** Behind another tab, behind an enlarged panel or scrolled out of sight */
const isHidden = computed(
  () =>
    pageVisibility.value !== 'visible' ||
    !!panel?.hidden.value ||
    !isInView.value,
)

/** What is asked for is of now, so the browser must not have it in its cache */
const isLive = computed(
  () =>
    isFollowingNow.value ||
    (wantedSrc.value !== undefined && !getDrawingTime(wantedSrc.value)),
)

const {
  asked: askedSrc,
  drawn,
  drawnTime,
  failed,
  isLoading,
  isOld,
  onLoad,
  onLoadError,
  refresh,
  refreshSoon,
  refreshRegularly,
} = useSsdDrawing({
  panelId: () => props.panelId,
  wanted: wantedSrc,
  isTimeBusy: isAnyTimeBusy,
  isLive,
  isHidden,
  reload: () => ssdComponent.value?.refresh(),
})
// Every minute, and also when FEWS does not answer what time it is
useRefreshCoordinator(refreshRegularly, {
  policies: ['onSystemTick', 'onInterval'],
  intervalMs: 1000 * 60 * 5,
})
// Back to now can be at the same drawing, which then has to be loaded again.
// The slider first gets to go to another one.
let followTimer: ReturnType<typeof setTimeout> | undefined
watch(isFollowingNow, (isFollowing) => {
  clearTimeout(followTimer)
  if (isFollowing) followTimer = setTimeout(refreshSoon)
})
onScopeDispose(() => clearTimeout(followTimer))

const status = computed(() =>
  getDrawingStatus({
    wanted: wantedSrc.value,
    drawn: drawn.value,
    failed: failed.value,
    isLoading: isLoading.value,
    isOld: isOld.value,
    hasListFailed: error.value !== undefined,
    outsideTime: outsideTime.value,
  }),
)

const isRetrying = ref(false)
async function retry(): Promise<void> {
  isRetrying.value = true
  const requests: Promise<void>[] = []
  if (error.value) requests.push(reloadList())
  if (failed.value) requests.push(refresh())
  await Promise.all(requests)
  isRetrying.value = false
}

const { height: lineHeight } = useElementSize(
  useTemplateRef('statusLine'),
  undefined,
  { box: 'border-box' },
)
const { height: drawingHeight } = useElementSize(drawingArea)

const { width: ssdContainerWidth } = useElementSize(ssdContainer)
const ssdMobile = computed(() => {
  return ssdContainerWidth.value < breakpoints.md
})
watch([ssdContainerWidth, drawingHeight], () => {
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
        message: t('ssd.actionNotSupported', { type: result.type }),
      })
  }
}

function onActionFailed(objectId: string): void {
  alertsStore.addAlert({
    type: 'error',
    message: t('ssd.actionFailed', { object: objectId }),
  })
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

.drawing {
  position: relative;
  flex: 1;
  min-height: 0;
  outline: none;
}

.child-container {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
}
</style>
