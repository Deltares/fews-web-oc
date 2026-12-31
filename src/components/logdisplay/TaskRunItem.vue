<template>
  <UiCard variant="outlined">
    <Collapsible v-model:open="expanded" class="tw:p-0 tw:h-full">
      <UiCard
        class="tw:flex-row tw:items-center tw:px-2 tw:gap-2 tw:w-full"
        @click="onExpansionPanelToggle"
        @dblclick.prevent
      >
        <UiTooltip>
          <template #activator="{ props }">
            <UiIcon
              class="tw:flex-none"
              :name="getIconForStatus(taskRun?.status)"
              :color="getColorForStatus(taskRun?.status)"
              size="20"
              v-bind="props"
            />
          </template>
          <span>{{ getStringForStatus(taskRun?.status) }}</span>
        </UiTooltip>
        <div
          class="tw:@container tw:py-1 tw:min-w-0 tw:flex-1 tw:select-text tw:cursor-pointer"
        >
          <div class="tw:truncate" :title="title">{{ title }}</div>
          <div
            class="tw:flex tw:items-center tw:gap-2 tw:text-xs tw:text-muted tw:tabular-nums"
          >
            <!-- The day is in the date separator above the item -->
            <span class="tw:flex-none" :title="fullEntryTime">
              <span class="tw:@md:hidden">{{
                toHumanReadableTime(entryTime)
              }}</span>
              <span class="tw:hidden tw:@md:inline">{{ fullEntryTime }}</span>
            </span>
            <span class="tw:truncate" :title="`T0: ${fullTimeZero}`">
              T0
              <span class="tw:@md:hidden">{{ shortTimeZero }}</span>
              <span class="tw:hidden tw:@md:inline">{{ fullTimeZero }}</span>
            </span>
            <span
              class="tw:ms-auto tw:flex tw:flex-none tw:items-center tw:gap-2 tw:text-on-surface"
            >
              <template
                v-for="level in manualLogLevels.toReversed()"
                :key="level"
              >
                <span
                  v-if="levelCount[logLevelToPiLogLevel(level)]"
                  class="tw:inline-flex tw:items-center tw:gap-0.5"
                >
                  <UiIcon
                    :name="levelToIcon(logLevelToPiLogLevel(level))"
                    :color="levelToColor(level)"
                    :label="levelToTitle(logLevelToPiLogLevel(level), t)"
                    :size="14"
                  />
                  {{ levelCount[logLevelToPiLogLevel(level)] }}
                </span>
              </template>
            </span>
          </div>
        </div>
        <CollapsibleTrigger>
          <template #render="{ props: triggerProps }">
            <UiIconButton
              v-bind="triggerProps"
              class="tw:shrink-0"
              :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              :label="title ?? t('logDisplay.taskRun')"
              @click.stop
            />
          </template>
        </CollapsibleTrigger>
      </UiCard>
      <CollapsiblePanel>
        <slot
          name="expansion"
          :expanded="expanded"
          :logs="logs"
          :taskRun="taskRun"
        >
          <DataTable
            v-if="taskRun"
            class="tw:mt-4 tw:overflow-x-auto"
            :tableData="tableData"
          />
        </slot>
      </CollapsiblePanel>
    </Collapsible>
  </UiCard>
</template>

<script setup lang="ts">
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/vue/collapsible'
import DataTable from '@/components/general/DataTable.vue'
import {
  type LogMessage,
  levelToIcon,
  levelToColor,
  levelToTitle,
  logLevelToPiLogLevel,
  manualLogLevels,
} from '@/lib/log'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  toDateAbsDifferenceString,
  toDateRangeString,
  toHumanReadableDateTime,
  toHumanReadableTime,
  toShortHumanReadableDate,
} from '@/lib/date'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import {
  getColorForTaskStatus,
  getIconForTaskStatus,
  getTaskStatusLabelKey,
  isTaskStatus,
  type TaskRun,
} from '@/lib/taskruns'

interface Props {
  title?: string
  entryTime?: string
  taskRun?: TaskRun
  logs: LogMessage[]
}

const props = defineProps<Props>()
const { t } = useI18n()

const expanded = defineModel<boolean>('expanded', { default: false })

const fullEntryTime = computed(() => toHumanReadableDateTime(props.entryTime))
const fullTimeZero = computed(() =>
  toHumanReadableDateTime(props.taskRun?.timeZeroTimestamp),
)
// Only with its day when that is not the day of the entry
const shortTimeZero = computed(() => {
  const timeZero = props.taskRun?.timeZeroTimestamp
  const isSameDay =
    timeZero != null &&
    props.entryTime !== undefined &&
    toDisplayDateTime(new Date(timeZero)).hasSame(
      toDisplayDateTime(new Date(props.entryTime)),
      'day',
    )
  return isSameDay
    ? toHumanReadableTime(timeZero)
    : toShortHumanReadableDate(timeZero)
})

const levelCount = computed(() =>
  props.logs.reduce(
    (acc, log) => {
      acc[log.level] = (acc[log.level] ?? 0) + 1
      return acc
    },
    {} as Record<LogMessage['level'], number>,
  ),
)

const tableData = computed(() => {
  const timeZero = props.taskRun?.timeZeroTimestamp
  const outputStart = props.taskRun?.outputStartTimestamp ?? timeZero
  const outputEnd = props.taskRun?.outputEndTimestamp ?? timeZero
  return [
    {
      columns: [
        {
          header: t('workflow.user'),
          value: props.taskRun?.userId ?? t('workflow.noUser'),
        },
        {
          header: t('workflow.taskRunId'),
          value: props.taskRun?.taskRunId,
        },
        {
          header: t('logDisplay.fssId'),
          value: props.taskRun?.fssId,
        },
      ],
    },
    {
      columns: [
        {
          header: 'T0',
          value: toHumanReadableDateTime(props.taskRun?.timeZeroTimestamp),
        },
      ],
    },
    {
      columns: [
        {
          header: t('workflow.outputTimeSpan'),
          subHeader: toDateAbsDifferenceString(outputStart, outputEnd),
          value: toDateRangeString(outputStart, outputEnd),
        },
      ],
    },
    {
      columns: [
        {
          header: t('workflow.taskDuration'),
          subHeader: toDateAbsDifferenceString(
            props.taskRun?.dispatchTimestamp,
            props.taskRun?.completionTimestamp,
          ),
          value: toDateRangeString(
            props.taskRun?.dispatchTimestamp,
            props.taskRun?.completionTimestamp,
          ),
        },
      ],
    },
  ]
})

function getIconForStatus(status: string | undefined) {
  return status && isTaskStatus(status)
    ? getIconForTaskStatus(status)
    : 'mdi-help-circle-outline'
}

function getStringForStatus(status: string | undefined) {
  return status && isTaskStatus(status)
    ? t(getTaskStatusLabelKey(status))
    : t('logDisplay.unknownStatus')
}

function getColorForStatus(status: string | undefined) {
  if (!status || !isTaskStatus(status)) return 'warning'
  const color = getColorForTaskStatus(status)
  if (color === 'grey-lighten-2') return 'muted'
  if (color === 'light-green-lighten-3') return 'success'
  return color
}

function onExpansionPanelToggle(event: MouseEvent) {
  const selectedText = globalThis.getSelection?.()?.toString().trim()

  // Do not toggle when click concludes a text selection gesture.
  if (selectedText) return

  // Ignore subsequent clicks in a double-click sequence.
  if (event.detail > 1) return
  expanded.value = !expanded.value
}
</script>
