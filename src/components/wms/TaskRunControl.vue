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
            <TaskRunControlItem :item="selectedTaskRun" :warning :missing>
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
        <UiList nav>
          <template v-for="group in groups" :key="group.title">
            <UiListSubheader v-if="group.items.length">
              {{ group.title }}
            </UiListSubheader>
            <UiListItem
              v-for="item in group.items"
              :key="item.taskRunId"
              :active="item.taskRunId === taskRunId"
              :aria-pressed="item.taskRunId === taskRunId"
              @click="selectTaskRun(item.taskRunId)"
            >
              <TaskRunControlItem
                :item="item"
                :nonCurrent="isNonCurrent(item)"
              />
            </UiListItem>
          </template>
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
import { getPanelRuns } from '@/lib/runs/panelRuns'
import { computed, ref, useId } from 'vue'
import type { TaskRun } from '@/lib/taskruns'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  /** The runs that FEWS says are not current (any more) */
  nonCurrentIds?: string[]
  /** What the control has to warn of, in place of the name of the workflow */
  warning?: string
  /** Why the map does not show the chosen run */
  missing?: string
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

const taskRuns = computed(() => taskRunsStore.sortedSelectedTaskRuns)

/** The same runs, in the same order, as in the panel with the picked runs */
const groups = computed(() => {
  const { current, picked } = getPanelRuns(
    taskRunsStore.sortedCurrentTaskRuns,
    taskRuns.value,
  )
  // The run of the map can be neither, as a current run that was replaced
  const shown = selectedTaskRun.value
  const isListed = [...current, ...picked].some(
    (run) => run.taskRunId === shown?.taskRunId,
  )
  return [
    { title: t('wms.currentTaskRuns'), items: current },
    { title: t('workflow.picked'), items: picked },
    {
      title: t('workflow.nonCurrent'),
      items: shown && !isListed ? [shown] : [],
    },
  ]
})

const selectedTaskRun = computed(() =>
  taskRunsStore.getTaskRunById(taskRunId.value),
)

/** What is said of the chosen run besides its name */
const selectedState = computed(
  () =>
    props.missing ??
    props.warning ??
    (isNonCurrent(selectedTaskRun.value)
      ? t('runNotice.nonCurrent')
      : undefined),
)

function selectTaskRun(id: string): void {
  taskRunId.value = id
  showMenu.value = false
  const isListedAsCurrent = taskRunsStore.currentTaskRuns.some(
    (run) => run.taskRunId === id && !isNonCurrent(run),
  )
  if (isListedAsCurrent) emit('pickCurrent')
}
</script>
