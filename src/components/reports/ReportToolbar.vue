<template>
  <UiToolbar class="tw:flex-wrap tw:py-1 tw:pe-2">
    <slot name="prepend" />
    <div
      v-if="settings.reportName && reports.length === 1 && report"
      class="tw:min-w-0 tw:truncate tw:px-3 tw:font-semibold"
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

    <template v-if="settings.analysisTimes">
      <div
        v-if="settings.nonCurrentReports && items.length"
        class="tw:flex tw:min-w-0 tw:items-center tw:gap-2"
      >
        <span :class="labelClasses" aria-hidden="true">
          {{ t('reports.analysisTime') }}
        </span>
        <UiSelect
          class="tw:min-w-0"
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
      >
        <span :class="labelClasses">{{ t('reports.analysisTime') }}</span>
        <span class="tw:truncate">{{ timeLabel(item, true) }}</span>
      </div>
    </template>

    <UiIconButton
      v-if="settings.downloadReport && item"
      icon="mdi-download"
      :label="t('reports.downloadReport')"
      @click="emit('download')"
    />
    <slot name="append" />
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
import { useIntervalFn } from '@vueuse/core'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const AGE_REFRESH_MS = 30_000

interface Props {
  settings: ReportSettings
  reports: Report[]
  report?: Report
  item?: ReportItem
}

const props = defineProps<Props>()
const emit = defineEmits<{
  selectReport: [report: Report]
  selectItem: [item: ReportItem]
  download: []
}>()

const { t } = useI18n()

const labelClasses = [fieldLabelClasses, 'tw:shrink-0 tw:whitespace-nowrap']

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
    label: timeLabel(item, item === props.item),
  })),
)

function timeLabel(item: ReportItem, withAge: boolean) {
  return [
    formatAnalysisTime(item.timeZero),
    withAge ? formatAge(item.timeZero, now.value, t) : undefined,
    item.isCurrent ? t('reports.current') : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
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
