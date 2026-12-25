<template>
  <UiToolbar ref="toolbar" class="tw:flex-wrap tw:py-1 tw:pe-2">
    <slot name="prepend" />
    <div
      v-if="settings.reportName && reports.length === 1 && report"
      class="tw:min-w-0 tw:truncate tw:px-3 tw:font-semibold"
      :class="{ 'report-toolbar__name--compact': compact }"
      :title="compact ? reportName(report) : undefined"
    >
      {{ reportName(report) }}
    </div>
    <div
      v-if="settings.reportName && reports.length > 1"
      class="tw:flex tw:min-w-0 tw:items-center tw:gap-2 tw:px-2"
    >
      <span :class="labelClasses" aria-hidden="true">
        {{ t('reports.report') }}
      </span>
      <UiSelect
        class="tw:min-w-0"
        style="--ui-select-width: 18rem"
        :aria-label="t('reports.report')"
        :items="reportOptions"
        :placeholder="t('reports.selectReport')"
        :model-value="report?.moduleInstanceId ?? null"
        @update:model-value="onSelectReport"
      />
    </div>

    <UiSpacer />

    <!-- In a compact toolbar one group that stays on a row; else its parts
         are parts of the toolbar themselves -->
    <div
      :class="compact ? 'report-toolbar__end--compact' : 'tw:contents'"
      data-testid="report-toolbar-end"
    >
      <template v-if="settings.analysisTimes">
        <div
          v-if="settings.nonCurrentReports && items.length"
          class="tw:flex tw:min-w-0 tw:items-center tw:gap-2"
          :class="{ 'report-toolbar__time--compact': compact }"
        >
          <span v-if="!isTight" :class="labelClasses" aria-hidden="true">
            {{ t('reports.analysisTime') }}
          </span>
          <UiSelect
            class="tw:min-w-0"
            :class="{ 'report-toolbar__time-value--compact': compact }"
            style="--ui-select-width: 22rem"
            :aria-label="t('reports.analysisTime')"
            :items="timeOptions"
            :placeholder="t('reports.selectAnalysisTime')"
            :model-value="item ? String(items.indexOf(item)) : null"
            @update:model-value="onSelectItem"
          />
        </div>
        <div
          v-else-if="!settings.nonCurrentReports && item"
          class="tw:flex tw:min-w-0 tw:items-center tw:gap-2 tw:me-2"
          :class="{ 'report-toolbar__time--compact': compact }"
          data-testid="report-analysis-time"
        >
          <span :class="[labelClasses, isTight && 'tw:sr-only']">{{
            t('reports.analysisTime')
          }}</span>
          <span
            class="tw:truncate"
            :class="{ 'report-toolbar__time-value--compact': compact }"
            >{{ timeLabel(item, !isTight) }}</span
          >
        </div>
      </template>

      <UiIconButton
        v-if="settings.downloadReport && item"
        icon="mdi-download"
        :label="t('reports.downloadReport')"
        @click="emit('download')"
      />
      <slot name="append" />
    </div>
  </UiToolbar>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { fieldLabelClasses } from '@/components/ui/field/classes'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiSelect, {
  type UiSelectValue,
} from '@/components/ui/select/UiSelect.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { formatAge } from '@/lib/date/formatAge'
import { formatAnalysisTime, reportName } from '@/lib/reports/reportLabels'
import type { ReportSettings } from '@/lib/topology/componentSettings/reportSettings'
import { systemTimeAuthority } from '@/services/system-time'
import type { Report, ReportItem } from '@deltares/fews-pi-requests'
import { useElementSize, useIntervalFn } from '@vueuse/core'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

const AGE_REFRESH_MS = 30_000

interface Props {
  settings: ReportSettings
  reports: Report[]
  report?: Report
  item?: ReportItem
  /**
   * For a small space, such as a dashboard panel: the toolbar needs fewer
   * rows. The names are shortened before a row is added, the analysis time
   * asks for the room of its date and time only, and it stays on a row with
   * the buttons after it.
   */
  compact?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  selectReport: [report: Report]
  selectItem: [item: ReportItem]
  download: []
}>()

const { t } = useI18n()

const labelClasses = [fieldLabelClasses, 'tw:shrink-0 tw:whitespace-nowrap']

// Below this width a compact toolbar leaves out the label and the age of the
// analysis time; the label stays the name of the control
const TIGHT_WIDTH_PX = 720
const { width: toolbarWidth } = useElementSize(useTemplateRef('toolbar'))
const isTight = computed(
  () =>
    props.compact &&
    toolbarWidth.value > 0 &&
    toolbarWidth.value < TIGHT_WIDTH_PX,
)

const now = ref(systemTimeAuthority.now())
useIntervalFn(() => {
  now.value = systemTimeAuthority.now()
}, AGE_REFRESH_MS)

const items = computed(() => props.report?.items ?? [])

const reportOptions = computed(() =>
  props.reports.map((report) => ({
    value: report.moduleInstanceId,
    label: reportName(report),
  })),
)

// The age only of the selected time, to keep the list narrow
const timeOptions = computed(() =>
  items.value.map((item, index) => ({
    value: String(index),
    label: timeLabel(item, item === props.item && !isTight.value),
  })),
)

function timeLabel(item: ReportItem, withAge: boolean) {
  const time = formatAnalysisTime(item.timeZero)
  const age = withAge ? formatAge(item.timeZero, now.value, t) : undefined
  const current = item.isCurrent ? t('reports.current') : undefined
  // In a compact toolbar the end can be cut off: the age goes first
  const parts = props.compact ? [time, current, age] : [time, age, current]
  return parts.filter(Boolean).join(' · ')
}

function onSelectReport(value: UiSelectValue) {
  const report = props.reports.find((r) => r.moduleInstanceId === value)
  if (report) emit('selectReport', report)
}

function onSelectItem(value: UiSelectValue) {
  const item = items.value[Number(value ?? Number.NaN)]
  if (item) emit('selectItem', item)
}
</script>

<style scoped>
/* What a compact toolbar gives its room to, in this order: the name of the
   panel, the name of the report, the analysis time beyond its date and time */
.report-toolbar__name--compact {
  flex: 500 1 8rem;
  max-width: max-content;
}

/* The analysis time and the buttons after it stay on one row */
.report-toolbar__end--compact {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  max-width: 100%;
}

/* The analysis time asks for the room of a date and time, and takes what
   there is up to its whole text: the date and time are never cut off */
.report-toolbar__time--compact {
  flex: 1 1 auto;
  min-width: 0;
}

.report-toolbar__time-value--compact {
  flex: 1 1 13rem;
  width: 13rem;
  min-width: 13rem;
  max-width: 22rem;
}
</style>
