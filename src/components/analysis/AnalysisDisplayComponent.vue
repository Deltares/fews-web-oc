<template>
  <div class="d-flex h-100 w-100 overflow-hidden">
    <UiNavigationDrawer
      v-model:open="drawer"
      label="Analysis selection"
      width="500"
    >
      <div v-show="tab === 'data-selection'" class="h-100">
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
      <div v-show="tab === 'analysis'" class="h-100">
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
      <div v-show="tab === 'workflows'">
        <AnalysisWorkflows :workflows="workflows" @addChart="addChart" />
      </div>
    </UiNavigationDrawer>
    <div class="flex-0-0">
      <v-toolbar-items class="flex-column mt-2 border-e border-t border-b">
        <v-btn
          v-for="tab in tabs"
          :key="tab.value"
          :icon="tab.icon"
          @click="toggleTab(tab.value)"
          height="40"
          :active="isActive(tab.value)"
          :disabled="tab.disabled"
          v-tooltip="tab.text"
        />
      </v-toolbar-items>
    </div>
    <div class="d-flex flex-column flex-1-1 overflow-auto">
      <v-card-title class="flex-0-0 d-flex ga-2 align-center">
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
      </v-card-title>
      <div class="w-100 overflow-y-auto">
        <AnalysisCollectionCharts
          v-if="selectedCollection.charts.length"
          v-model:collection="selectedCollection"
          v-model:domain="visibleDomain"
          :fullBrushDomain="fullBrushDomain"
          :series="series"
          :brushSeries="brushSeries"
          :settings="settings"
          :startTime="startTime"
          :endTime="endTime"
          class="flex-1-1"
          @addChart="addChart"
        />
        <v-card-text v-else> Select some data to display </v-card-text>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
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
import { computed, ref, watch } from 'vue'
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
    return addDuration(new Date(), {
      days: -liveUpdate.daysBeforeNow,
    })
  }
  return settings.startTime
})

const endTime = computed(() => {
  const settings = selectedCollection.value.settings
  const liveUpdate = settings.liveUpdate
  if (liveUpdate.enabled) {
    return addDuration(new Date(), {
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

const { series } = useTimeSeries(requests, timeSeriesOptions, true, undefined, {
  policies: [],
  immediate: true,
})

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
  showBrush,
  undefined,
  { policies: [], immediate: true },
)

const tab = ref()
const drawer = ref(false)
watch(tab, () => {
  drawer.value = tab.value !== undefined
})

function isActive(tabName: string) {
  return tab.value === tabName
}

function toggleTab(tabName: string) {
  tab.value = tab.value === tabName ? undefined : tabName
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
      text: 'Data Selection',
    },
    {
      value: 'analysis',
      icon: 'mdi-finance',
      text: 'Analysis',
      disabled: !canDoAnalysis.value,
    },
    {
      value: 'workflows',
      icon: 'mdi-tools',
      text: 'Analysis Workflows',
      enabled: workflows.value.length > 0,
    },
  ].filter((tab) => tab.enabled !== false),
)

watch(tabs, () => {
  if (!tab.value) return

  // When active tab is disabled, switch to the first enabled tab
  const activeTab = tabs.value.find((t) => t.value === tab.value)
  if (!activeTab || activeTab.disabled) {
    const firstEnabledTab = tabs.value.find((t) => !t.disabled)
    tab.value = firstEnabledTab ? firstEnabledTab.value : undefined
  }
})
</script>
