<template>
  <div class="tw:flex tw:h-full tw:w-full tw:overflow-hidden">
    <!-- On a small window the drawer lies over the page, as there is no room
         next to it. It only closes by itself, see `onDrawerOpen`. -->
    <UiNavigationDrawer
      :open="isDrawerOpen"
      :temporary="mdAndDown"
      :label="t('analysis.selectionPanel')"
      :width="500"
      @update:open="onDrawerOpen"
    >
      <div ref="drawerSlot" class="tw:h-full" />
    </UiNavigationDrawer>
    <!-- Kept here and moved into the drawer: a drawer over the page removes
         its content when it closes, and what was filled in has to stay -->
    <div hidden>
      <Teleport :to="drawerSlot ?? 'body'" :disabled="!drawerSlot">
        <div class="tw:h-full" @scroll.capture="rememberScroll">
          <div v-show="tab === 'data-selection'" class="tw:h-full">
            <AnalysisDataSelection
              :charts="selectedCollection.charts"
              :filters="config.filters"
              :boundingBox="boundingBox"
              :config="config.selectionPanel"
              :startTime="startTime"
              :endTime="endTime"
              @addChart="addChart"
            />
          </div>
          <div v-show="tab === 'analysis'" class="tw:h-full">
            <AnalysisFunctions
              :charts="selectedCollection.charts"
              :series="series"
              :startTime="startTime"
              :endTime="endTime"
              :config="config"
              :settings="settings"
              @addChart="addChart"
            />
          </div>
          <div v-show="tab === 'workflows'" class="tw:h-full">
            <AnalysisWorkflows :workflows="workflows" @addChart="addChart" />
          </div>
        </div>
      </Teleport>
    </div>
    <div class="tw:flex-none">
      <div class="tw:flex tw:flex-col tw:mt-2">
        <UiIconButton
          v-for="tab in tabs"
          :key="tab.value"
          :icon="tab.icon"
          @click="toggleTab(tab.value)"
          :active="isActive(tab.value)"
          :aria-pressed="isActive(tab.value)"
          :disabled="tab.disabled"
          :label="tab.text"
        />
      </div>
    </div>
    <div class="tw:flex tw:flex-col tw:flex-1 tw:overflow-auto">
      <UiCardTitle
        class="tw:flex-none tw:flex tw:flex-wrap tw:gap-2 tw:items-center"
      >
        <AnalysisCollection
          v-model:collections="collections"
          v-model:selectedCollectionName="selectedCollectionName"
          :config="config"
        />
        <AnalysisDateRange
          v-model:settings="selectedCollection.settings"
          :startTime="startTime"
          :endTime="endTime"
        />
      </UiCardTitle>
      <div class="tw:w-full tw:overflow-y-auto">
        <AnalysisCollectionCharts
          v-if="selectedCollection.charts.length"
          v-model:collection="selectedCollection"
          v-model:domain="visibleDomain"
          :fullBrushDomain="fullBrushDomain"
          :series="series"
          :brushSeries="brushSeries"
          :loadStatus="loadStatus"
          :settings="settings"
          :startTime="startTime"
          :endTime="endTime"
          class="tw:flex-1"
          @addChart="addChart"
        />
        <UiCardText v-else>{{ t('analysis.selectData') }}</UiCardText>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiCardTitle from '@/components/ui/card/UiCardTitle.vue'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import { UiNavigationDrawer } from '@/components/ui/drawer'
import AnalysisDataSelection from '@/components/analysis/AnalysisDataSelection.vue'
import AnalysisCollectionCharts from './AnalysisCollectionCharts.vue'
import AnalysisCollection from '@/components/analysis/AnalysisCollection.vue'
import AnalysisFunctions from '@/components/analysis/functions/AnalysisFunctions.vue'
import AnalysisWorkflows from '@/components/analysis/workflows/AnalysisWorkflows.vue'
import AnalysisDateRange from '@/components/analysis/AnalysisDateRange.vue'
import type {
  ActionRequest,
  BoundingBox,
  DataAnalysisDisplayElement,
} from '@deltares/fews-pi-requests'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useTimeSeries } from '@/services/useTimeSeries'
import {
  type ComponentSettings,
  getDefaultSettings,
} from '@/lib/topology/componentSettings'
import {
  type Chart,
  type Collection,
  hasValidFilterCharts,
} from '@/lib/analysis'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { useAvailableTimeStepsStore } from '@/stores/availableTimeSteps'
import { addDuration } from '@/lib/date'
import { useChartZoom } from '@/services/useFetchDomain'
import { getBrushDomain } from '@/lib/charts/brush'
import { systemTimeAuthority } from '@/services/system-time'

interface Props {
  config: DataAnalysisDisplayElement
  boundingBox?: BoundingBox
  settings?: ComponentSettings
}

const props = withDefaults(defineProps<Props>(), {
  settings: () => getDefaultSettings(),
})
const collections = defineModel<Collection[]>('collections', {
  required: true,
})

// Fetch colors and time steps from stores
useTaskRunColorsStore()
useAvailableTimeStepsStore()

const userSettings = useUserSettingsStore()
const { t } = useI18n()

const selectedCollectionName = ref<string>(collections.value[0].name)
watch(
  () => collections.value,
  (newCollections) => {
    if (!newCollections.some((c) => c.name === selectedCollectionName.value)) {
      selectedCollectionName.value = newCollections[0].name
    }
  },
)

const selectedCollection = computed<Collection>({
  get: () => {
    const collection = collections.value.find(
      (c) => c.name === selectedCollectionName.value,
    )
    if (!collection) {
      throw new Error(
        `Collection with name ${selectedCollectionName.value} not found`,
      )
    }
    return collection
  },
  set: (updatedCollection) => {
    collections.value = collections.value.map((collection) =>
      collection.name === selectedCollectionName.value
        ? updatedCollection
        : collection,
    )
  },
})

function addChart(chart: Chart) {
  selectedCollection.value = {
    ...selectedCollection.value,
    charts: [chart, ...selectedCollection.value.charts],
  }
}

const requests = computed<ActionRequest[]>((prevRequests) => {
  const newRequests = selectedCollection.value.charts
    .filter((chart) => chart.type === 'filter')
    .flatMap((chart) => chart.requests)
    .filter((req, i, s) => i === s.findIndex((r) => r.key === req.key))

  if (
    prevRequests &&
    JSON.stringify(newRequests) === JSON.stringify(prevRequests)
  ) {
    return prevRequests
  }

  return newRequests
})

const fullDomain = computed<[Date, Date] | undefined>(() => {
  const fullDomainTimes = selectedCollection.value.charts
    .filter((chart) => chart.type === 'filter')
    .flatMap((chart) => chart.fullDomain?.map((d) => d.getTime()) ?? [])

  if (fullDomainTimes.length < 2) return

  return [
    new Date(Math.min(...fullDomainTimes)),
    new Date(Math.max(...fullDomainTimes)),
  ]
})

const startTime = computed(() => {
  const settings = selectedCollection.value.settings
  const liveUpdate = settings.liveUpdate
  if (liveUpdate.enabled) {
    return addDuration(systemTimeAuthority.now(), {
      days: -liveUpdate.daysBeforeNow,
    })
  }
  return settings.startTime
})

const endTime = computed(() => {
  const settings = selectedCollection.value.settings
  const liveUpdate = settings.liveUpdate
  if (liveUpdate.enabled) {
    return addDuration(systemTimeAuthority.now(), {
      days: liveUpdate.daysAfterNow,
    })
  }
  return settings.endTime
})

// The time range the user zoomed, panned or brushed to, or undefined to show
// the whole date range. Another collection or date range shows the whole
// range again; a live update range keeps the zoom while it moves.
const { visibleDomain, fetchDomain: domain } = useChartZoom({
  period: () =>
    startTime.value && endTime.value
      ? [startTime.value, endTime.value]
      : undefined,
  periodKey: () => {
    const { startTime, endTime, liveUpdate } = selectedCollection.value.settings
    return [
      selectedCollectionName.value,
      liveUpdate.enabled
        ? liveUpdate
        : [new Date(startTime).getTime(), new Date(endTime).getTime()],
    ]
  },
})

const timeSeriesOptions = computed(() => ({
  startTime: domain.value.startTime ?? startTime.value,
  endTime: domain.value.endTime ?? endTime.value,
  thinning: true,
  useDisplayUnits: userSettings.useDisplayUnits,
  convertDatum: userSettings.convertDatum,
}))

// A live update is asked for when the time of now is known
const canFetch = () =>
  !selectedCollection.value.settings.liveUpdate.enabled ||
  !systemTimeAuthority.isAwaitingFews()

const { series, loadStatus } = useTimeSeries(
  requests,
  timeSeriesOptions,
  canFetch,
  undefined,
  {
    policies: [],
    immediate: true,
  },
)

const showBrush = computed(
  () => userSettings.get('charts.brush')?.value === true,
)
const fullBrushDomain = computed(() =>
  getBrushDomain(fullDomain.value?.[0], fullDomain.value?.[1], [
    startTime.value,
    endTime.value,
  ]),
)
const brushOptions = computed(() => ({
  startTime: fullBrushDomain.value[0],
  endTime: fullBrushDomain.value[1],
  thinning: true,
  useDisplayUnits: userSettings.useDisplayUnits,
  convertDatum: userSettings.convertDatum,
}))
const { series: brushSeries } = useTimeSeries(
  requests,
  brushOptions,
  () => showBrush.value && canFetch(),
  undefined,
  { policies: [], immediate: true },
)

const { mdAndDown } = useBreakpoints()
const drawerSlot = useTemplateRef('drawerSlot')
/** The last one that was chosen, which stays while the drawer is closed */
const tab = ref<string>()
const isDrawerOpen = ref(false)

// Content that moves in the page, out of a drawer over it and back, loses how
// far its lists were scrolled
const scrolled = new Map<Element, number>()

function rememberScroll({ target }: Event) {
  if (target instanceof Element) scrolled.set(target, target.scrollTop)
}

watch(
  drawerSlot,
  async (slot) => {
    if (!slot) return
    // Once the content is in it
    await nextTick()
    for (const [element, top] of scrolled) element.scrollTop = top
  },
  { flush: 'post' },
)

// The drawer also asks to open when the window gets wide; it stays as it is
function onDrawerOpen(isOpen: boolean) {
  if (!isOpen) isDrawerOpen.value = false
}

function isActive(tabName: string) {
  return isDrawerOpen.value && tab.value === tabName
}

function toggleTab(tabName: string) {
  isDrawerOpen.value = !isActive(tabName)
  tab.value = tabName
}

const canDoAnalysis = computed(() =>
  hasValidFilterCharts(selectedCollection.value.charts),
)

const workflows = computed(() => props.config.toolBoxes.toolboxWorkflows ?? [])

const tabs = computed(() =>
  [
    {
      value: 'data-selection',
      icon: 'mdi-database',
      text: t('analysis.tabs.dataSelection'),
    },
    {
      value: 'analysis',
      icon: 'mdi-finance',
      text: t('analysis.tabs.analysis'),
      disabled: !canDoAnalysis.value,
    },
    {
      value: 'workflows',
      icon: 'mdi-tools',
      text: t('analysis.tabs.workflows'),
      enabled: workflows.value.length > 0,
    },
  ].filter((tab) => tab.enabled !== false),
)

watch(tabs, () => {
  if (!tab.value) return

  // When active tab is disabled, switch to the first enabled tab
  const activeTab = tabs.value.find((item) => item.value === tab.value)
  if (!activeTab || activeTab.disabled) {
    const firstEnabledTab = tabs.value.find((item) => !item.disabled)
    tab.value = firstEnabledTab?.value
    if (!firstEnabledTab) isDrawerOpen.value = false
  }
})
</script>
