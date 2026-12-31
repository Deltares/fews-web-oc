<template>
  <span class="tw:flex tw:min-w-0 tw:items-center tw:gap-2 tw:text-start">
    <RunMark v-if="item" :task-run-id="item.taskRunId" :color="color" />
    <span class="tw:flex tw:min-w-0 tw:flex-col">
      <!-- A warning lies over the name, so that the control keeps its size and
           nothing around it moves -->
      <span class="selected-task-run-title tw:relative">
        <span v-if="missing" class="tw:block tw:truncate" :title="missing">
          {{ missing }}
        </span>
        <span
          v-else
          class="tw:block tw:truncate"
          :class="{ 'tw:invisible': warning }"
        >
          {{ workflowName }}
        </span>
        <span
          v-if="warning && !missing"
          class="tw:absolute tw:inset-0 tw:truncate"
          :title="warning"
          data-testid="run-select-warning"
        >
          <NoticeFlag :word="warning" isWarning />
        </span>
      </span>
      <span
        class="selected-task-run-subtitle tw:truncate tw:text-(--ui-muted)"
        :title="subtitle"
      >
        {{ subtitle }}
      </span>
      <span v-if="nonCurrent" class="tw:sr-only">{{
        t('runNotice.nonCurrent')
      }}</span>
    </span>
    <slot name="append" />
  </span>
</template>

<script setup lang="ts">
import NoticeFlag from '@/components/general/NoticeFlag.vue'
import RunMark from '@/components/timeseries/RunMark.vue'
import type { TaskRun } from '@/lib/taskruns'
import { toShortHumanReadableDate } from '@/lib/date'
import { useRunName } from '@/services/useRunName'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  item: TaskRun | undefined
  /** Said to a screen reader; the mark alone does not tell */
  nonCurrent?: boolean
  /** Shown in place of the name of the workflow */
  warning?: string
  /** The same, when the map does not show this run at all */
  missing?: string
}
const { item } = defineProps<Props>()
const { t } = useI18n()

const taskRunColorsStore = useTaskRunColorsStore()
const { getWorkflowName, getWhatIfName } = useRunName()

const workflowName = computed(() =>
  item ? getWorkflowName(item) : t('wms.unknownTask'),
)

/** T0, and as in the panel what sets the run apart from others */
const subtitle = computed(() => {
  if (!item) return ''
  return [
    toShortHumanReadableDate(item.timeZeroTimestamp),
    getWhatIfName(item),
    item.description,
  ]
    .filter(Boolean)
    .join(' · ')
})

const color = computed(() =>
  item ? taskRunColorsStore.getColor(item.taskRunId) : undefined,
)
</script>

<style scoped>
.selected-task-run-title {
  line-height: 1.1;
  font-weight: normal;
  text-transform: none;
}

.selected-task-run-subtitle {
  font-size: 0.75rem;
  line-height: 1.1;
  font-weight: normal;
  text-transform: none;
}
</style>
