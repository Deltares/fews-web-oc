<template>
  <div class="tw:flex tw:relative tw:flex-col tw:h-full tw:w-full">
    <!-- A dashboard panel always has its name and buttons, also without any
         of the controls and without a report -->
    <ReportToolbar
      v-if="showToolbar || panel"
      :settings="settings.report"
      :reports="reports ?? []"
      :report="selectedReport"
      :item="selectedItem"
      :compact="!!panel"
      :dimmable="isDimmable && !!src"
      @select-report="select"
      @select-item="(item) => selectedReport && select(selectedReport, item)"
      @download="downloadFile"
    >
      <template #prepend>
        <!-- The name gives way before the toolbar needs another row -->
        <DashboardPanelTitle
          :shown-name="shownReportName"
          collapsible
          :min-chars="12"
        />
      </template>
      <template #append><DashboardPanelActions /></template>
    </ReportToolbar>

    <!-- In the tab order while there is a report to scroll with the keyboard;
         otherwise it only takes the focus of a button that is removed -->
    <section
      ref="reportArea"
      :aria-label="frameTitle"
      :tabindex="viewState === 'ready' ? 0 : -1"
      class="report-display-view__canvas tw:relative tw:min-h-0 tw:flex-1 tw:w-full tw:overflow-auto tw:bg-(--ui-surface) tw:focus-visible:outline-solid tw:focus-visible:outline-(length:--ui-ring-width) tw:focus-visible:-outline-offset-2 tw:focus-visible:outline-(--ui-ring)"
    >
      <ReportViewState
        :state="viewState"
        :analysis-time="analysisTime"
        :can-show-current="resolved.status === 'missing' && resolved.hasCurrent"
        @retry="retry"
        @show-current="onShowCurrent"
      />
      <div v-if="viewState === 'ready'" ref="reportContent">
        <ReactiveIframe
          :src="src"
          :title="frameTitle"
          class="report-display-view__item tw:w-full"
          @dimmable="isDimmable = $event"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import DashboardPanelActions from '@/components/dashboard/DashboardPanelActions.vue'
import DashboardPanelTitle from '@/components/dashboard/DashboardPanelTitle.vue'
import ReactiveIframe from '@/components/products/ReactiveIframe.vue'
import ReportToolbar from '@/components/reports/ReportToolbar.vue'
import ReportViewState, {
  type ReportViewStatus,
} from '@/components/reports/ReportViewState.vue'
import { downloadFileWithXhr } from '@/lib/download'
import { buildReportFileName } from '@/lib/reports/reportFileName'
import { formatAnalysisTime, reportName } from '@/lib/reports/reportLabels'
import { getRequestHeaders } from '@/lib/requests/transformRequest'
import {
  type ComponentSettings,
  getDefaultSettings,
} from '@/lib/topology/componentSettings'
import { configManager } from '@/services/application-config'
import { getReportUrl, useReport } from '@/services/useReport'
import { useReports } from '@/services/useReports'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import { usePanelContent } from '@/services/usePanelContent'
import { useReportSelection } from '@/services/useReportSelection'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import {
  computed,
  inject,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { routeLocationKey } from 'vue-router'

interface Props {
  topologyNode?: TopologyNode
  settings?: ComponentSettings
  /** Keep the selection in the URL; the default on the reports page */
  syncQuery?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  settings: () => getDefaultSettings(),
  syncQuery: undefined,
})

const { t } = useI18n()
const route = inject(routeLocationKey, undefined)

const showToolbar = computed(
  () =>
    props.settings.report.reportName ||
    props.settings.report.analysisTimes ||
    props.settings.report.downloadReport,
)

const panel = useDashboardPanel()

// Unknown until the topology node has been loaded
const moduleInstanceIds = computed(
  () =>
    props.topologyNode &&
    (props.topologyNode.reportDisplay?.reports.map((r) => r.moduleInstanceId) ??
      []),
)

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const {
  reports,
  error: reportsError,
  reload: reloadReports,
} = useReports(baseUrl, moduleInstanceIds)

const { resolved, chosen, select, showCurrent } = useReportSelection(reports, {
  syncUrl: props.syncQuery ?? route?.name === 'TopologyReports',
  itemSelectable: () => props.settings.report.nonCurrentReports,
  node: () => props.topologyNode?.id,
})
// The full display of a panel opens with the report the user chose in it
if (panel) {
  watchEffect(() => {
    const entries = Object.entries(chosen.value ?? {}).filter(
      (entry): entry is [string, string] => !!entry[1],
    )
    panel.setFullDisplayQuery(
      entries.length > 0 ? Object.fromEntries(entries) : undefined,
    )
  })
  onBeforeUnmount(() => panel.setFullDisplayQuery())
}

const selectedReport = computed(() =>
  resolved.value.status === 'empty' ? undefined : resolved.value.report,
)
const selectedItem = computed(() =>
  resolved.value.status === 'found' ? resolved.value.item : undefined,
)

// The name the toolbar shows as text: of the only report
const shownReportName = computed(() =>
  props.settings.report.reportName &&
  reports.value?.length === 1 &&
  selectedReport.value
    ? reportName(selectedReport.value)
    : undefined,
)

const {
  reportHtml,
  isLoading: isReportLoading,
  error: reportError,
  reload: reloadReport,
} = useReport(baseUrl, selectedItem)

const src = ref('')
const isDimmable = ref(false)

function revokeSrc() {
  if (src.value) {
    globalThis.URL.revokeObjectURL(src.value)
    src.value = ''
  }
}

watch(
  reportHtml,
  (html) => {
    revokeSrc()
    if (!html) return
    const blob = new Blob([html], { type: 'text/html' })
    src.value = globalThis.URL.createObjectURL(blob)
  },
  { immediate: true },
)

onBeforeUnmount(revokeSrc)

const viewState = computed<ReportViewStatus>(() => {
  if (reportsError.value) return 'reports-error'
  if (!reports.value) return 'loading'
  if (resolved.value.status === 'missing') return 'missing'
  if (!selectedItem.value) return 'empty'
  if (reportError.value) return 'report-error'
  if (isReportLoading.value) return 'loading'
  return src.value ? 'ready' : 'empty'
})

/** Of the selected report, or of the one a link asked for */
const analysisTime = computed(() => {
  const time =
    resolved.value.status === 'missing'
      ? resolved.value.requested.analysisTime
      : selectedItem.value?.timeZero
  return time ? formatAnalysisTime(time) : undefined
})

const frameTitle = computed(() => {
  const name = selectedReport.value
    ? reportName(selectedReport.value)
    : t('reports.report')
  return selectedItem.value
    ? t('reports.frameTitle', { name, time: analysisTime.value })
    : name
})

const reportArea = useTemplateRef<HTMLElement>('reportArea')
const reportContent = useTemplateRef<HTMLElement>('reportContent')
// The frame is as high as its document, or has no height while it loads
usePanelContent(
  'text',
  reportArea,
  () => reportContent.value?.offsetHeight || undefined,
  reportContent,
)

function retry() {
  reportArea.value?.focus()
  void (viewState.value === 'reports-error' ? reloadReports() : reloadReport())
}

function onShowCurrent() {
  reportArea.value?.focus()
  showCurrent(selectedReport.value)
}

async function downloadFile() {
  const item = selectedItem.value
  if (!item) return

  const url = getReportUrl(baseUrl, {
    moduleInstanceId: item.moduleInstanceId,
    taskRunId: item.taskRunId,
    reportId: item.reportId,
  })

  const fileName = buildReportFileName(item, selectedReport.value?.mimeType)
  const headers = await getRequestHeaders()
  await downloadFileWithXhr(url, fileName, headers)
}
</script>

<style scoped>
.report-display-view__item {
  background-color: white;
}
</style>
