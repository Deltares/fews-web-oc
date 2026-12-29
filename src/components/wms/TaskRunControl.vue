<template>
  <ControlChip v-if="taskRuns.length > 0">
    <UiIconButton
      :icon="
        taskRunId ? 'mdi-chart-box-multiple' : 'mdi-chart-box-multiple-outline'
      "
      :label="t('wms.showTaskRuns')"
      :aria-pressed="!!taskRunId"
      @click="emit('toggle')"
    />
    <template v-if="taskRunId">
      <UiDivider vertical />
      <MapControlPanel v-model:open="showMenu" :label="t('wms.selectTaskRun')">
        <template #activator="{ props: activatorProps, open }">
          <UiButton
            v-bind="activatorProps"
            :aria-label="t('wms.selectTaskRun')"
            :aria-describedby="selectedState ? stateId : undefined"
            class="tw:min-w-0 tw:pe-1"
          >
            <TaskRunControlItem :item="selectedTaskRun" :warning="warning">
              <template #append>
                <SelectIcon :active="open" />
              </template>
            </TaskRunControlItem>
          </UiButton>
          <!-- The name of the button hides what is in it -->
          <span v-if="selectedState" :id="stateId" hidden>{{
            selectedState
          }}</span>
        </template>
        <UiList>
          <UiListSubheader>{{ t('wms.currentTaskRuns') }}</UiListSubheader>
          <UiListItem
            v-for="item in currentTaskRuns"
            :key="item.taskRunId"
            :active="item.taskRunId === taskRunId"
            @click="selectTaskRun(item.taskRunId)"
          >
            <TaskRunControlItem :item="item" :nonCurrent="isNonCurrent(item)" />
          </UiListItem>
          <UiListSubheader>{{ t('wms.nonCurrentTaskRuns') }}</UiListSubheader>
          <UiListItem
            v-for="item in taskRuns"
            :key="item.taskRunId"
            :active="item.taskRunId === taskRunId"
            @click="selectTaskRun(item.taskRunId)"
          >
            <TaskRunControlItem :item="item" :nonCurrent="isNonCurrent(item)" />
          </UiListItem>
        </UiList>
      </MapControlPanel>
    </template>
  </ControlChip>
</template>

<script setup lang="ts">
import ControlChip from '@/components/wms/ControlChip.vue'
import MapControlPanel from '@/components/map/MapControlPanel.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { UiList, UiListItem, UiListSubheader } from '@/components/ui/list'
import SelectIcon from '@/components/general/SelectIcon.vue'
import TaskRunControlItem from '@/components/wms/TaskRunControlItem.vue'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { computed, ref, useId } from 'vue'
import type { TaskRun } from '@/lib/taskruns'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  /** The runs that FEWS says are not current (any more) */
  nonCurrentIds?: string[]
  /** What the control has to warn of, in place of the name of the workflow */
  warning?: string
}>()
const taskRunId = defineModel<string>('taskRunId')
const emit = defineEmits<{
  /** Off, or on again, see useTaskRunSelection */
  toggle: []
  /** A current run was picked from the list */
  pickCurrent: []
}>()

const { t } = useI18n()
const showMenu = ref(false)
const stateId = useId()

// The copy of the store can be old
function isNonCurrent(run: TaskRun | undefined): boolean {
  return (
    !!run && (!run.isCurrent || !!props.nonCurrentIds?.includes(run.taskRunId))
  )
}

const taskRunsStore = useTaskRunsStore()

const currentTaskRuns = computed(() => taskRunsStore.currentTaskRuns)
const taskRuns = computed(() => taskRunsStore.sortedSelectedTaskRuns)

const selectedTaskRun = computed(() =>
  taskRunsStore.getTaskRunById(taskRunId.value),
)

/** What is said of the chosen run besides its name */
const selectedState = computed(
  () =>
    props.warning ??
    (isNonCurrent(selectedTaskRun.value)
      ? t('runNotice.nonCurrent')
      : undefined),
)

function selectTaskRun(id: string): void {
  taskRunId.value = id
  showMenu.value = false
  const isListedAsCurrent = currentTaskRuns.value.some(
    (run) => run.taskRunId === id && !isNonCurrent(run),
  )
  if (isListedAsCurrent) emit('pickCurrent')
}
</script>
