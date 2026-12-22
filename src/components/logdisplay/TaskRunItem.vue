<template>
  <UiCard variant="outlined">
    <Collapsible v-model:open="expanded" class="tw:p-0 tw:h-full log-item">
      <UiCard
        class="tw:flex-row tw:items-center tw:px-2 tw:gap-2 tw:w-full"
        @click="onExpansionPanelToggle"
        @dblclick.prevent
      >
        <UiTooltip>
          <template #activator="{ props }">
            <UiIcon
              class="tw:me-2 tw:flex-none"
              :name="getIconForStatus(taskRun?.status)"
              :color="getColorForStatus(taskRun?.status)"
              size="20"
              v-bind="props"
            />
          </template>
          <span>{{ getStringForStatus(taskRun?.status) }}</span>
        </UiTooltip>
        <div
          class="tw:py-2 tw:min-w-0 tw:flex-1 tw:select-text tw:cursor-pointer"
        >
          <div class="tw:flex tw:items-center tw:gap-2">
            <div class="tw:truncate">
              {{ title }}
            </div>
            <UiCardSubtitle class="tw:p-0 wide-only">{{
              toHumanReadableDateTime(entryTime)
            }}</UiCardSubtitle>
          </div>
          <div class="tw:flex tw:items-center tw:gap-2 tw:flex-wrap">
            <div class="tw:flex tw:flex-col tw:gap-1">
              <UiCardSubtitle class="tw:p-0 narrow-only">{{
                toHumanReadableDateTime(entryTime)
              }}</UiCardSubtitle>
              <UiCardSubtitle class="tw:p-0">
                T0: {{ toHumanReadableDateTime(taskRun?.timeZeroTimestamp) }}
              </UiCardSubtitle>
            </div>
            <div
              class="tw:flex tw:items-center tw:gap-2 tw:flex-wrap tw:ms-auto log-item__chips-wrap"
            >
              <template
                v-for="level in manualLogLevels.toReversed()"
                :key="level"
              >
                <UiChip
                  v-if="levelCount[logLevelToPiLogLevel(level)]"
                  :prepend-icon="levelToIcon(level)"
                  :color="levelToColor(level)"
                  square
                  class="tw:ms-0"
                  >{{
                    levelCount[logLevelToPiLogLevel(level)].toString()
                  }}</UiChip
                >
              </template>
            </div>
          </div>
        </div>
        <CollapsibleTrigger>
          <template #render="{ props: triggerProps }">
            <UiIconButton
              v-bind="triggerProps"
              class="tw:shrink-0"
              :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              :label="title ?? 'Task run'"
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
            class="tw:mt-4 wide-only"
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
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiCardSubtitle from '@/components/ui/card/UiCardSubtitle.vue'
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
  logLevelToPiLogLevel,
  manualLogLevels,
} from '@/lib/log'
import { computed, ref } from 'vue'
import {
  toDateAbsDifferenceString,
  toDateRangeString,
  toHumanReadableDateTime,
} from '@/lib/date'
import {
  convertTaskStatusToString,
  getColorForTaskStatus,
  getIconForTaskStatus,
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

const expanded = ref(false)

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
          header: 'User',
          value: props.taskRun?.userId ?? 'No user',
        },
        {
          header: 'Task run ID',
          value: props.taskRun?.taskRunId,
        },
        {
          header: 'FSS ID',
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
          header: `Output time span`,
          subHeader: toDateAbsDifferenceString(outputStart, outputEnd),
          value: toDateRangeString(outputStart, outputEnd),
        },
      ],
    },
    {
      columns: [
        {
          header: 'Task duration',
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
    ? convertTaskStatusToString(status)
    : 'Unknown status'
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

<style scoped>
.log-item {
  container-type: inline-size;
}

.narrow-only {
  display: none;
}

@container (max-width: 600px) {
  .wide-only {
    display: none;
  }

  .narrow-only {
    display: inherit;
  }
}
</style>
