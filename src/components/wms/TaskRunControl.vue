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
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const taskRunId = defineModel<string>('taskRunId')
const emit = defineEmits<{
  /** Off, or on again, see useTaskRunSelection */
  toggle: []
}>()

const { t } = useI18n()
const showMenu = ref(false)

const taskRunsStore = useTaskRunsStore()

const currentTaskRuns = computed(() => taskRunsStore.currentTaskRuns)
const taskRuns = computed(() => taskRunsStore.sortedSelectedTaskRuns)

const selectedTaskRun = computed(() =>
  taskRunsStore.getTaskRunById(taskRunId.value),
)

function selectTaskRun(id: string): void {
  taskRunId.value = id
  showMenu.value = false
}
</script>
