<template>
  <div class="tw:flex tw:relative tw:flex-col tw:h-full tw:w-full">
    <UiToolbar v-if="showToolbar">
      <DashboardPanelTitle
        :shown-name="
          settings.report.reportName && reports?.length === 1
            ? reportToTitle(reports[0])
            : undefined
        "
      />
      <template v-if="settings.report.reportName">
        <div v-if="!reports?.length" class="tw:ml-5">No reports available</div>
        <div v-else-if="reports?.length === 1" class="tw:ml-5">
          {{ reportToTitle(reports[0]) }}
        </div>
        <UiSelect
          v-else
          label="Report"
          :model-value="selectedReport?.moduleInstanceId"
          :items="
            reports.map((item) => ({
              value: item.moduleInstanceId,
              label: reportToTitle(item),
            }))
          "
          @update:model-value="
            (value) =>
              (selectedReport = reports?.find(
                (item) => item.moduleInstanceId === value,
              ))
          "
      /></template>
      <UiSpacer />
      <template v-if="settings.report.analysisTimes">
        <template
          v-if="!settings.report.nonCurrentReports && selectedReportItem"
        >
          <div class="tw:flex tw:flex-col tw:mr-3">
            <small> Analysis time </small>
            <div>{{ reportItemToTitle(selectedReportItem) }}</div>
          </div>
        </template>
        <UiSelect
          v-else-if="reportItems.length"
          label="Analysis time"
          :model-value="
            selectedReportItem ? reportItemToId(selectedReportItem) : null
          "
          :items="
            reportItems.map((item) => ({
              value: reportItemToId(item),
              label:
                reportItemToTitle(item) + (item.isCurrent ? ' (Current)' : ''),
            }))
          "
          @update:model-value="
            (value) =>
              (selectedReportItem = reportItems.find(
                (item) => reportItemToId(item) === value,
              ))
          "
      /></template>
      <UiIconButton
        v-if="selectedReportItem && settings.report.downloadReport"
        icon="mdi-download"
        label="Download Report"
        @click="downloadFile"
      />
      <DashboardPanelActions />
    </UiToolbar>
    <div
      class="report-display-view__canvas tw:min-h-0 tw:flex-1 tw:w-full tw:overflow-y-auto"
    >
      <ReactiveIframe
        :src="src"
        class="report-display-view__item tw:w-full"
      ></ReactiveIframe>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'

import { useReports } from '@/services/useReports'
import {
  type ReportItem,
  type Report,
  type TopologyNode,
} from '@deltares/fews-pi-requests'
import { computed, ref, watch } from 'vue'
import { configManager } from '@/services/application-config'
import { downloadFileWithXhr } from '@/lib/download'
import {
  type ComponentSettings,
  getDefaultSettings,
} from '@/lib/topology/componentSettings'
import ReactiveIframe from '@/components/products/ReactiveIframe.vue'
import DashboardPanelTitle from '@/components/dashboard/DashboardPanelTitle.vue'
import DashboardPanelActions from '@/components/dashboard/DashboardPanelActions.vue'
import { getReportUrl, useReport } from '@/services/useReport'
import { getRequestHeaders } from '@/lib/requests/transformRequest'
import { formatDisplayDateOrText } from '@/lib/date/formatDisplayDate'

interface Props {
  topologyNode?: TopologyNode
  settings?: ComponentSettings
}

const props = withDefaults(defineProps<Props>(), {
  settings: () => getDefaultSettings(),
})

const showToolbar = computed(
  () =>
    props.settings.report.reportName ||
    props.settings.report.analysisTimes ||
    props.settings.report.downloadReport,
)

const moduleInstanceIds = computed(() => {
  return (
    props.topologyNode?.reportDisplay?.reports.map((r) => r.moduleInstanceId) ??
    []
  )
})

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const { reports } = useReports(baseUrl, moduleInstanceIds)

const selectedReport = ref<Report>()
const reportItems = computed(() => {
  return selectedReport.value?.items ?? []
})

const src = computed(() => {
  if (!reportHtml.value) return ''
  const blob = new Blob([reportHtml.value], { type: 'text/html' })
  const url = globalThis.URL.createObjectURL(blob)
  return url
})

const selectedReportItem = ref<ReportItem>()
watch(reports, () => {
  if (reports.value?.length) {
    selectedReport.value =
      reports.value.find((r) => r.items.find((i) => i.isCurrent)) ??
      reports.value[0]
  } else {
    selectedReport.value = undefined
  }
})

watch(selectedReport, () => {
  const items = selectedReport.value?.items
  if (items?.length) {
    selectedReportItem.value = items.find((i) => i.isCurrent) ?? items[0]
  } else {
    selectedReportItem.value = undefined
  }
})

const { reportHtml } = useReport(
  baseUrl,
  () => selectedReportItem.value?.moduleInstanceId,
  () => selectedReportItem.value?.taskRunId,
  () => selectedReportItem.value?.reportId,
)

function reportItemToId(item: ReportItem) {
  return `${item.moduleInstanceId} - ${item.taskRunId} - ${item.reportId}`
}

function reportItemToTitle(item: ReportItem) {
  return formatDisplayDateOrText(item.timeZero, 'dateTime')
}

function reportToTitle(item: Report) {
  return item.moduleInstanceName ?? item.moduleInstanceId
}

async function downloadFile() {
  const report = selectedReportItem.value
  if (!report) return

  const url = getReportUrl(baseUrl, {
    moduleInstanceId: report.moduleInstanceId,
    taskRunId: report.taskRunId,
    reportId: report.reportId,
  })

  const fileName = `${report.timeZero}-${report.moduleInstanceId}`
  const headers = await getRequestHeaders()
  await downloadFileWithXhr(url, fileName, headers)
}
</script>

<style scoped>
.report-display-view__item {
  background-color: white;
}
</style>
