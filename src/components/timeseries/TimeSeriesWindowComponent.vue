<template>
  <Teleport to="#main" :disabled="!reportExportMode">
    <div
      class="tw:flex tw:flex-col"
      :class="
        reportExportMode
          ? 'report-export-main tw:bg-surface'
          : 'tw:h-full tw:w-full'
      "
    >
      <WindowComponent
        :toolBar="reportExportMode ? 'true' : settings.general.toolBar"
      >
        <template v-slot:toolbar>
          <div
            v-if="reportExportMode"
            ref="reportToolbarTarget"
            class="tw:flex tw:w-full"
          />
          <template v-else>
            <slot name="toolbar-prepend" />
            <template v-if="displayTypeItems.length > 1">
              <PanelRowPart part="mainChoice" :entries="displayTypeEntries">
                <UiSegmentedControl
                  class="tw:shrink-0"
                  size="bar"
                  :label="t('charts.displayType.label')"
                  :items="displayTypeItems"
                  :model-value="displayType"
                  @update:model-value="onDisplayTypeChange"
                />
              </PanelRowPart>
              <UiDivider
                v-if="displayConfig?.title"
                vertical
                decorative
                :class="windowTitleDividerClasses"
              />
            </template>
            <PanelRowPart
              part="selection"
              :entries="titleEntries ?? ownTitleEntries"
              :stays="isTitleOfPanel"
              :keep="titleEntries ? KEEP_SELECT_PX : KEEP_NAME_PX"
              wrap
              :class="windowTitleClasses"
            >
              <slot name="toolbar-title">
                <WindowTitle
                  v-if="displayConfig?.title"
                  class="tw:truncate tw:px-2"
                  data-title-text
                  :title="displayConfig.title"
                >
                  {{ displayConfig.title }}
                </WindowTitle>
              </slot>
            </PanelRowPart>
          </template>
        </template>
        <template v-if="!reportExportMode" v-slot:toolbar-append>
          <TimeSeriesDisplayActions
            :displayConfig="displayConfig"
            :currentTime="currentTime"
            :dynamicReport="dynamicReport"
            :downloadReport="reportDownloadEnabled"
            :filter="filter"
            :settings="settings"
            @export-report="openReportExport"
          />
          <slot name="toolbar-append" />
        </template>
        <TimeSeriesComponent
          :config="displayConfig ?? undefined"
          :elevation-chart-config="elevationChartDisplayconfig ?? undefined"
          :brush-chart-config="brushChartConfig ?? undefined"
          :disable-thinning="disableThinning"
          :current-time="currentTime"
          :displayType="displayType"
          @update:displayType="onDisplayTypeChange"
          :information-content="informationContent"
          :dynamic-report="dynamicReport"
          :report-settings="reportSettings"
          :report-node-id="reportNodeId"
          :download-report="reportDownloadEnabled"
          :report-export-mode="reportExportMode"
          :report-toolbar-target="reportToolbarTarget"
          @close-report-export="reportExportMode = false"
          :settings="settings"
        >
        </TimeSeriesComponent>
      </WindowComponent>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import {
  UiSegmentedControl,
  type UiSegmentedItem,
} from '@/components/ui/segmented'
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import { isSameName, useDashboardPanel } from '@/services/useDashboardPanel'
import { KEEP_NAME_PX, type PanelMenuEntry } from '@/services/usePanelRow'
import { computed, ref, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  windowTitleClasses,
  windowTitleDividerClasses,
} from '@/components/general/windowTitle'
import WindowComponent from '@/components/general/WindowComponent.vue'
import WindowTitle from '@/components/general/WindowTitle.vue'
import TimeSeriesComponent from '@/components/timeseries/TimeSeriesComponent.vue'
import TimeSeriesDisplayActions from '@/components/timeseries/TimeSeriesDisplayActions.vue'
import { DisplayConfig, DisplayType } from '@/lib/display/DisplayConfig'
import {
  type ChartsSettings,
  type ComponentSettings,
} from '@/lib/topology/componentSettings'
import type { DynamicReportPanelConfig } from '@/services/useDynamicReport'
import type {
  FilterActionsFilter,
  TimeSeriesGridActionsFilter,
} from '@deltares/fews-pi-requests'

interface Props {
  displayConfig?: DisplayConfig | null
  brushChartConfig?: DisplayConfig | null
  disableThinning?: boolean
  elevationChartDisplayconfig?: DisplayConfig | null
  currentTime?: Date
  informationContent?: string | null
  dynamicReport?: DynamicReportPanelConfig | null
  reportSettings?: ComponentSettings
  reportNodeId?: string
  downloadReport?: boolean
  filter?: FilterActionsFilter | TimeSeriesGridActionsFilter
  settings: ChartsSettings
  /** What the slot of the title is in the menu of a dashboard panel */
  titleEntries?: PanelMenuEntry[]
}

const props = withDefaults(defineProps<Props>(), { downloadReport: true })
const { t } = useI18n()
const reportExportMode = ref(false)
const reportToolbarTarget = ref<HTMLElement>()
const reportDownloadEnabled = computed(
  () =>
    props.downloadReport &&
    (props.reportSettings?.report.downloadReport ?? true),
)

function toDisplayType(
  value: typeof props.settings.general.startPanel,
): DisplayType {
  switch (value) {
    case 'metaDataPanel':
      return DisplayType.Information
    case 'timeSeriesChart':
      return DisplayType.TimeSeriesChart
    case 'timeSeriesTable':
      return DisplayType.TimeSeriesTable
    case 'verticalProfileChart':
      return DisplayType.ElevationChart
    case 'dynamicReportDisplay':
      return DisplayType.DynamicReport
    case 'verticalProfileTable':
      throw new Error('Vertical profile table is not supported')
    default:
      throw new Error(`Unknown start panel: ${value}`)
  }
}

const displayType = ref<DisplayType>(
  toDisplayType(props.settings.general.startPanel),
)
// Whether the user explicitly selected a display type, in which case the
// start panel should no longer be selected automatically once it becomes
// available (e.g. after asynchronously loading its content).
const userSelectedDisplayType = ref(false)
watch(
  () => props.settings.general.startPanel,
  (newValue) => {
    displayType.value = toDisplayType(newValue)
    userSelectedDisplayType.value = false
  },
  { immediate: true },
)

function onDisplayTypeChange(value: DisplayType | null) {
  if (value === null) return
  displayType.value = value
  userSelectedDisplayType.value = true
}

function openReportExport() {
  onDisplayTypeChange(DisplayType.DynamicReport)
  reportExportMode.value = true
}

watch(
  [
    () => props.dynamicReport?.displayId,
    () => props.dynamicReport?.locationId,
    displayType,
    reportDownloadEnabled,
  ],
  () => {
    reportExportMode.value = false
  },
  { flush: 'sync' },
)

const displayTypeItems = ref<UiSegmentedItem<DisplayType>[]>([])

/** With the padding and the arrow of the button */
const KEEP_SELECT_PX = 96
// In a dashboard panel, for what the row of the toolbar has no room for
const panel = useDashboardPanel()
const isTitleOfPanel = computed(() =>
  isSameName(props.displayConfig?.title, panel?.name.value),
)
const displayTypeEntries = computed<PanelMenuEntry[]>(() => [
  {
    id: 'displayType',
    name: t('charts.displayType.label'),
    icon: 'mdi-chart-box-outline',
    choices: displayTypeItems.value.map(({ value, label, disabled }) => ({
      value,
      name: label,
      disabled,
    })),
    chosen: displayType.value,
    choose: (value) => onDisplayTypeChange(value as DisplayType),
  },
])
const ownTitleEntries = computed<PanelMenuEntry[]>(() => {
  const title = props.displayConfig?.title
  return title ? [{ id: 'title', name: title }] : []
})

watchEffect(() => {
  const noElevationCharts =
    (props.elevationChartDisplayconfig?.subplots?.length ?? 0) === 0
  const elevationChartsDefined = props.elevationChartDisplayconfig !== undefined

  const noTooltip = props.informationContent === null
  const tooltipDefined = props.informationContent !== undefined

  const chartEnabled = props.settings.timeSeriesChart.enabled
  const elevationChartEnabled =
    props.settings.verticalProfileChart.enabled && elevationChartsDefined
  const tableEnabled = props.settings.timeSeriesTable.enabled
  const metaDataEnabled = props.settings.metaDataPanel.enabled && tooltipDefined

  const dynamicReportEnabled = props.settings.dynamicReportDisplay.enabled
  const noDynamicReport = props.dynamicReport === null
  const enabledItems = [
    {
      icon: 'mdi-chart-line',
      label: t('charts.displayType.chart'),
      value: DisplayType.TimeSeriesChart,
      hidden: !chartEnabled,
    },
    {
      icon: 'mdi-elevation-rise',
      label: t('charts.displayType.verticalProfile'),
      value: DisplayType.ElevationChart,
      iconClass: 'tw:-rotate-90',
      disabled: noElevationCharts,
      hidden: !elevationChartEnabled,
    },
    {
      icon: 'mdi-table',
      label: t('charts.displayType.table'),
      value: DisplayType.TimeSeriesTable,
      hidden: !tableEnabled,
    },
    {
      icon: 'mdi-information-outline',
      label: t('charts.displayType.information'),
      value: DisplayType.Information,
      disabled: noTooltip,
      hidden: !metaDataEnabled,
    },
    {
      icon: 'mdi-table-clock',
      label: t('charts.displayType.report'),
      value: DisplayType.DynamicReport,
      disabled: noDynamicReport,
      hidden: !dynamicReportEnabled,
    },
  ].filter((item) => !item.hidden)
  const activeItems = enabledItems
    .filter((item) => !item.disabled)
    .map((dt) => dt.value)
  const startDisplayType = toDisplayType(props.settings.general.startPanel)
  if (
    !userSelectedDisplayType.value &&
    activeItems.includes(startDisplayType)
  ) {
    displayType.value = startDisplayType
  } else if (!activeItems.includes(displayType.value)) {
    displayType.value = activeItems[0] ?? DisplayType.Unknown
  }
  displayTypeItems.value = enabledItems
})
</script>

<style scoped>
.report-export-main {
  position: absolute;
  inset: 0;
  z-index: 1001;
}

@media print {
  .report-export-main {
    position: static;
  }
}
</style>
