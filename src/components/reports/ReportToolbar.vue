<template>
  <UiToolbar ref="toolbar" class="tw:flex-wrap tw:py-1 tw:pe-2">
    <slot name="prepend" />
    <PanelRowPart
      v-if="settings.reportName && reports.length === 1 && report"
      part="selection"
      :entries="[{ id: 'report', name: reportName(report) }]"
      :stays="isNameOfPanel"
      :keep="KEEP_NAME_PX"
      class="report-toolbar__name"
    >
      <div
        class="tw:min-w-0 tw:truncate tw:px-3 tw:font-semibold"
        :title="compact ? reportName(report) : undefined"
      >
        {{ reportName(report) }}
      </div>
    </PanelRowPart>
    <PanelRowPart
      v-if="settings.reportName && reports.length > 1"
      part="selection"
      :entries="[
        {
          id: 'report',
          name: t('reports.report'),
          icon: 'mdi-file-document-outline',
          choices: reportOptions.map(toChoice),
          chosen: report?.moduleInstanceId,
          choose: onSelectReport,
        },
      ]"
      :stays="isNameOfPanel"
      :keep="KEEP_SELECT_PX"
      class="report-toolbar__name"
    >
      <div class="tw:flex tw:min-w-0 tw:items-center tw:gap-2 tw:px-2">
        <span v-if="!isTight" :class="labelClasses" aria-hidden="true">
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
    </PanelRowPart>

    <UiSpacer />

    <!-- Not a part that can go into the menu: it is a warning -->
    <ReportNotCurrent v-if="settings.analysisTimes && isNotCurrent" />

    <template v-if="settings.analysisTimes">
      <span
        v-if="compact && item"
        ref="ownTime"
        class="report-toolbar__own-time"
        :class="{
          'report-toolbar__room-of-select': settings.nonCurrentReports,
        }"
        aria-hidden="true"
        >{{ formatAnalysisTime(item.timeZero) }}</span
      >
      <PanelRowPart
        v-if="settings.nonCurrentReports && items.length"
        part="time"
        :keep="keepTime"
        :entries="[
          {
            id: 'analysisTime',
            name: t('reports.analysisTime'),
            icon: 'mdi-clock-outline',
            choices: timeOptions.map(toChoice),
            chosen: item ? String(items.indexOf(item)) : undefined,
            choose: onSelectItem,
          },
        ]"
      >
        <div class="tw:flex tw:min-w-0 tw:items-center tw:gap-2">
          <span v-if="!isTight" :class="labelClasses" aria-hidden="true">
            {{ t('reports.analysisTime') }}
          </span>
          <div
            :class="
              compact ? 'report-toolbar__time-value--compact' : 'tw:contents'
            "
          >
            <!-- As wide as the chosen time, to give the select that room -->
            <span
              v-if="compact"
              class="report-toolbar__time-sizer report-toolbar__room-of-select"
              aria-hidden="true"
              >{{ item ? timeLabel(item, !isTight) : '' }}</span
            >
            <UiSelect
              class="tw:min-w-0"
              :class="{ 'report-toolbar__time-select--compact': compact }"
              :style="`--ui-select-width: ${compact ? '100%' : '22rem'}`"
              :aria-label="t('reports.analysisTime')"
              :items="timeOptions"
              :placeholder="t('reports.selectAnalysisTime')"
              :model-value="item ? String(items.indexOf(item)) : null"
              @update:model-value="onSelectItem"
            />
          </div>
        </div>
      </PanelRowPart>
      <PanelRowPart
        v-else-if="!settings.nonCurrentReports && item"
        part="time"
        :keep="keepTime"
        :entries="[
          {
            id: 'analysisTime',
            name: `${t('reports.analysisTime')}: ${timeLabel(item, true)}`,
            icon: 'mdi-clock-outline',
          },
        ]"
      >
        <div
          class="tw:flex tw:min-w-0 tw:items-center tw:gap-2 tw:me-2"
          data-testid="report-analysis-time"
        >
          <span :class="[labelClasses, isTight && 'tw:sr-only']">{{
            t('reports.analysisTime')
          }}</span>
          <span class="tw:truncate">{{ timeLabel(item, !isTight) }}</span>
        </div>
      </PanelRowPart>
    </template>

    <OriginalPaperButton
      v-if="dimmable"
      :compact="compact || toolbarWidth < TIGHT_WIDTH_PX"
    />
    <PanelRowPart
      v-if="settings.downloadReport && item"
      part="download"
      :entries="[
        {
          id: 'download',
          name: t('reports.downloadReport'),
          icon: 'mdi-download',
          action: () => emit('download'),
        },
      ]"
    >
      <UiIconButton
        icon="mdi-download"
        :label="t('reports.downloadReport')"
        @click="emit('download')"
      />
    </PanelRowPart>
    <slot name="append" />
  </UiToolbar>
</template>

<script setup lang="ts">
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import OriginalPaperButton from '@/components/general/OriginalPaperButton.vue'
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
import { isSameName, useDashboardPanel } from '@/services/useDashboardPanel'
import { KEEP_NAME_PX, providePanelRow } from '@/services/usePanelRow'
import type { Report, ReportItem } from '@deltares/fews-pi-requests'
import { useElementSize, useIntervalFn } from '@vueuse/core'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import ReportNotCurrent from './ReportNotCurrent.vue'

const AGE_REFRESH_MS = 30_000

interface Props {
  settings: ReportSettings
  reports: Report[]
  report?: Report
  item?: ReportItem
  /**
   * For a dashboard panel: the toolbar has one row, see `usePanelRow`, and
   * the analysis time asks for the room of its date and time only.
   */
  compact?: boolean
  /** The report is white paper, which is dimmed in the dark theme */
  dimmable?: boolean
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
/** Of a select, enough to tell its choice from others */
const KEEP_SELECT_PX = 140
const toolbar = useTemplateRef('toolbar')
providePanelRow(toolbar)
const { width: toolbarWidth } = useElementSize(toolbar)
const isTight = computed(
  () =>
    props.compact &&
    toolbarWidth.value > 0 &&
    toolbarWidth.value < TIGHT_WIDTH_PX,
)

// A compact toolbar has no room for the age, and an older report shows no
// mark: it says so itself. Only when the report is known not to be current
const isNotCurrent = computed(
  () => props.compact && props.item?.isCurrent === false,
)

const now = ref(systemTimeAuthority.now())
useIntervalFn(() => {
  now.value = systemTimeAuthority.now()
}, AGE_REFRESH_MS)

const items = computed(() => props.report?.items ?? [])

const panel = useDashboardPanel()
// The mark of the current report may be cut off in a panel, the time may not
const { width: ownTimeWidth } = useElementSize(
  useTemplateRef<HTMLElement>('ownTime'),
  undefined,
  { box: 'border-box' },
)
const keepTime = computed(() => Math.ceil(ownTimeWidth.value) || undefined)

const isNameOfPanel = computed(
  () =>
    !!props.report && isSameName(reportName(props.report), panel?.name.value),
)

const toChoice = (option: { value: string; label: string }) => ({
  value: option.value,
  name: option.label,
})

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
/* Shortened before the analysis time is */
.report-toolbar__name {
  --row-shrink: 1000;
}

/* The width of the time without its mark, to measure */
.report-toolbar__own-time {
  position: absolute;
  padding-inline-end: 0.75rem;
  white-space: nowrap;
  visibility: hidden;
}

/* The padding and the arrow of the select */
.report-toolbar__room-of-select {
  padding-inline: 0
    calc(
      2 * var(--ui-control-px) + var(--ui-control-gap) +
        var(--ui-icon-size-sm) + 4px
    );
}

/* The select is as wide as its text needs: the date, the time and the mark
   of the current report are not cut off */
.report-toolbar__time-value--compact {
  display: grid;
  flex: 0 1 auto;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
}

.report-toolbar__time-sizer,
.report-toolbar__time-select--compact {
  grid-area: 1 / 1;
}

.report-toolbar__time-sizer {
  height: 0;
  overflow: hidden;
  white-space: nowrap;
  visibility: hidden;
}
</style>
