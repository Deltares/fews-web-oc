<template>
  <li
    class="tw:flex tw:items-start tw:gap-1 tw:border-0 tw:border-t tw:border-solid tw:border-border tw:py-1 tw:text-sm tw:first:border-t-0"
  >
    <!-- On one line, or in a narrow panel all rows on two -->
    <div
      class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-wrap tw:items-center tw:gap-x-4 tw:gap-y-1"
    >
      <div class="tw:flex tw:min-w-0 tw:flex-[1_1_13rem] tw:gap-3">
        <span class="tw:min-w-0 tw:flex-1 tw:truncate" :title="run.name">{{
          run.name
        }}</span>
        <span class="tw:shrink-0 tw:text-muted tw:tabular-nums">{{
          t('whatIfRuns.timeZero', { time: toTime(run.timeZeroTimestamp) })
        }}</span>
      </div>
      <div
        class="tw:flex tw:min-w-0 tw:flex-[1_1_17rem] tw:flex-wrap tw:items-center tw:gap-x-3 tw:gap-y-1 tw:tabular-nums"
      >
        <span class="tw:flex tw:items-center tw:gap-1">
          <UiIcon :name="status.icon" size="sm" :class="status.color" />
          {{ status.text }}
        </span>
        <template v-if="progress">
          <div class="tw:w-12">
            <TaskRunProgress
              :dispatch-timestamp="run.dispatchTimestamp ?? null"
              :expected-runtime-seconds="expectedRuntimeSeconds"
              color="info"
            />
          </div>
          <span class="tw:text-muted">{{ progress }}</span>
        </template>
        <div
          v-if="canShowResult || canShowDetails"
          class="tw:ms-auto tw:flex tw:gap-1"
        >
          <UiButton
            v-if="canShowResult"
            size="sm"
            variant="tonal"
            :loading="isAsking"
            :aria-label="`${t('whatIfRuns.showResult')}: ${run.name}`"
            @click="showResult"
          >
            {{ t('whatIfRuns.showResult') }}
          </UiButton>
          <UiButton
            v-if="canShowDetails"
            size="sm"
            variant="text"
            :aria-label="`${t('whatIfRuns.details')}: ${run.name}`"
            @click="showDetails"
          >
            {{ t('whatIfRuns.details') }}
          </UiButton>
        </div>
      </div>
      <span
        role="status"
        class="tw:text-muted"
        :class="answer ? 'tw:w-full' : 'tw:absolute'"
        >{{ answer }}</span
      >
    </div>
    <UiIconButton
      icon="mdi-close"
      size="sm"
      data-remove
      :label="t('whatIfRuns.remove', { name: run.name })"
      @click="emit('remove')"
    />
  </li>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import TaskRunProgress from '@/components/tasks/TaskRunProgress.vue'
import { toHumanReadableTime, toShortHumanReadableDate } from '@/lib/date'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import {
  getTaskStatusCategory,
  TaskStatus,
  TaskStatusCategory,
} from '@/lib/taskruns'
import { useShowRun, type ShowRunAnswer } from '@/services/useShowRun'
import { useSidePanelControl } from '@/services/useSidePanelControl'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useSystemTimeStore } from '@/stores/systemTime'
import {
  hasNoResult,
  useWhatIfRunsStore,
  type WhatIfRun,
} from '@/stores/whatIfRuns'

const { run } = defineProps<{ run: WhatIfRun }>()
const emit = defineEmits<{ remove: [] }>()

const MINUTE_MS = 60_000

const { t } = useI18n()
const store = useWhatIfRunsStore()
const workflows = useAvailableWorkflowsStore()
const systemTime = useSystemTimeStore()
const sidePanels = useSidePanelControl()
const { showRun, displayKey } = useShowRun()

/** With the date when it is not of today */
function toTime(timestamp: number): string {
  const isToday = toDisplayDateTime(timestamp).hasSame(
    toDisplayDateTime(systemTime.systemTime),
    'day',
  )
  return isToday
    ? toHumanReadableTime(timestamp)
    : toShortHumanReadableDate(timestamp)
}

function toDuration(milliseconds: number): string {
  const minutes = Math.ceil(milliseconds / MINUTE_MS)
  return minutes < 60
    ? t('whatIfRuns.minutes', { minutes })
    : t('whatIfRuns.hours', {
        hours: Math.floor(minutes / 60),
        minutes: minutes % 60,
      })
}

const failingSince = computed(() => store.getFailingSince(run))

const category = computed(() =>
  run.status && run.status !== 'unknown'
    ? getTaskStatusCategory(run.status)
    : undefined,
)

const expectedRuntimeSeconds = computed(
  () => workflows.byId(run.workflowId)?.expectedRuntimeSeconds || null,
)

/** Nothing before it runs */
const elapsed = computed(() =>
  category.value === TaskStatusCategory.Running && run.dispatchTimestamp
    ? Math.max(0, systemTime.systemTime.getTime() - run.dispatchTimestamp)
    : undefined,
)

const remaining = computed(() =>
  elapsed.value !== undefined && expectedRuntimeSeconds.value
    ? expectedRuntimeSeconds.value * 1000 - elapsed.value
    : undefined,
)

/** Next to the progress bar; nothing when the expected time is not known */
const progress = computed(() => {
  if (remaining.value === undefined || failingSince.value) return undefined
  if (remaining.value < 0) {
    return t('whatIfRuns.longerThanExpected')
  }
  return remaining.value < MINUTE_MS
    ? t('whatIfRuns.almostReady')
    : t('whatIfRuns.left', { duration: toDuration(remaining.value) })
})

const status = computed(() => {
  if (failingSince.value) {
    return {
      text: t('whatIfRuns.status.notKnownSince', {
        time: toTime(failingSince.value),
      }),
      icon: 'mdi-help-circle-outline',
      color: 'tw:text-muted',
    }
  }
  if (run.status === 'unknown') {
    return {
      text: t('whatIfRuns.status.unknown'),
      icon: 'mdi-help-circle-outline',
      color: 'tw:text-muted',
    }
  }
  switch (category.value) {
    case TaskStatusCategory.Running:
      return {
        text: runningText.value,
        icon: 'mdi-cog',
        color: 'tw:text-primary',
      }
    case TaskStatusCategory.Completed:
      return {
        text: run.completionTimestamp
          ? t('whatIfRuns.status.readyAt', {
              time: toTime(run.completionTimestamp),
            })
          : t('whatIfRuns.status.ready'),
        icon: 'mdi-check-circle',
        color: 'tw:text-success',
      }
    case TaskStatusCategory.PartlyCompleted:
      return {
        text: t('whatIfRuns.status.partlyCompleted'),
        icon: 'mdi-progress-check',
        color: 'tw:text-warning',
      }
    case TaskStatusCategory.Failed:
      return {
        text: t(
          run.status === TaskStatus.Terminated
            ? 'whatIfRuns.status.terminated'
            : 'whatIfRuns.status.failed',
        ),
        icon: 'mdi-alert-circle-outline',
        color: 'tw:text-error',
      }
    default:
      return {
        text: t('whatIfRuns.status.submitted'),
        icon: 'mdi-timer-sand',
        color: 'tw:text-info',
      }
  }
})

/** How long it runs, when it is not known how long that takes */
const runningText = computed(() => {
  const isExpected = remaining.value !== undefined && remaining.value >= 0
  return elapsed.value === undefined || elapsed.value < MINUTE_MS || isExpected
    ? t('whatIfRuns.status.running')
    : t('whatIfRuns.runningFor', { duration: toDuration(elapsed.value) })
})

const canShowResult = computed(
  () =>
    !!run.taskRunId &&
    (category.value === TaskStatusCategory.Completed ||
      category.value === TaskStatusCategory.PartlyCompleted),
)

const canShowDetails = computed(
  () =>
    !!run.taskRunId &&
    run.status !== 'unknown' &&
    (hasNoResult(run) ||
      category.value === TaskStatusCategory.PartlyCompleted) &&
    sidePanels.canOpen('taskOverview'),
)

const isAsking = ref(false)
const lastAnswer = ref<ShowRunAnswer>()
const answer = computed(() =>
  lastAnswer.value && lastAnswer.value !== 'shown'
    ? t(`whatIfRuns.answer.${lastAnswer.value}`)
    : undefined,
)
// It is about the display that was open
watch(displayKey, () => (lastAnswer.value = undefined))

async function showResult() {
  const { taskRunId, dispatchTimestamp } = run
  if (!taskRunId || isAsking.value) return
  isAsking.value = true
  lastAnswer.value = undefined
  try {
    const result = await showRun({ taskRunId, dispatchTimestamp })
    if (result === 'unknown') store.setUnknown(run.taskId)
    else lastAnswer.value = result
  } finally {
    isAsking.value = false
  }
}

function showDetails() {
  if (!run.taskRunId) return
  const { taskRunId, workflowId } = run
  sidePanels.push({
    type: 'taskOverview',
    props: { shownRun: { taskRunId, workflowId } },
  })
}
</script>
