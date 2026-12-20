<template>
  <ControlChip v-if="numberOfTaskRuns > 0">
    <UiIconButton
      :icon="
        taskRunId ? 'mdi-chart-box-multiple' : 'mdi-chart-box-multiple-outline'
      "
      :label="t('wms.showTaskRuns')"
      :aria-pressed="!!taskRunId"
      @click="toggleTaskRunId"
    />
    <template v-if="taskRunId">
      <UiDivider vertical />
      <MapControlPanel v-model:open="showMenu" :label="t('wms.selectTaskRun')">
        <template #activator="{ props: activatorProps, open }">
          <UiButton
            v-bind="activatorProps"
            :aria-label="t('wms.selectTaskRun')"
            class="tw:min-w-0 tw:pe-1"
          >
            <TaskRunControlItem :item="selectedTaskRun">
              <template #append>
                <SelectIcon :active="open" />
              </template>
            </TaskRunControlItem>
          </UiButton>
        </template>
        <UiList>
          <UiListSubheader>{{ t('wms.currentTaskRuns') }}</UiListSubheader>
          <UiListItem
            v-for="item in currentTaskRuns"
            :key="item.taskRunId"
            :active="item.taskRunId === taskRunId"
            @click="selectTaskRun(item.taskRunId)"
          >
            <TaskRunControlItem :item="item" />
          </UiListItem>
          <UiListSubheader>{{ t('wms.nonCurrentTaskRuns') }}</UiListSubheader>
          <UiListItem
            v-for="item in taskRuns"
            :key="item.taskRunId"
            :active="item.taskRunId === taskRunId"
            @click="selectTaskRun(item.taskRunId)"
          >
            <TaskRunControlItem :item="item" />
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
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const taskRunId = defineModel<string>('taskRunId')

const { t } = useI18n()
const showMenu = ref(false)

const taskRunsStore = useTaskRunsStore()

const currentTaskRuns = computed(() => taskRunsStore.currentTaskRuns)
const taskRuns = computed(() => taskRunsStore.sortedSelectedTaskRuns)

const selectedTaskRun = computed(() =>
  taskRunsStore.getTaskRunById(taskRunId.value),
)

const numberOfTaskRuns = computed(() => taskRuns.value.length)

watch(numberOfTaskRuns, (newNumberOfTaskRuns, oldNumberOfTaskRuns) => {
  if (newNumberOfTaskRuns > 0 && oldNumberOfTaskRuns == 0) {
    taskRunId.value = taskRuns.value[0].taskRunId
  }
})

watch(
  taskRuns,
  (newRuns) => {
    if (
      taskRunId.value &&
      !newRuns.some((taskRun) => taskRun.taskRunId === taskRunId.value)
    ) {
      taskRunId.value = newRuns[0]?.taskRunId
    }
  },
  { deep: true },
)

function selectTaskRun(id: string): void {
  taskRunId.value = id
  showMenu.value = false
}

let lastSelectedTaskRunId: string | undefined = undefined

function toggleTaskRunId() {
  if (taskRunId.value === undefined) {
    if (
      lastSelectedTaskRunId &&
      taskRuns.value.some((t) => t.taskRunId === lastSelectedTaskRunId)
    ) {
      taskRunId.value = lastSelectedTaskRunId
    } else {
      taskRunId.value = taskRuns.value[0]?.taskRunId
    }
  } else {
    lastSelectedTaskRunId = taskRunId.value
    taskRunId.value = undefined
  }
}
</script>
