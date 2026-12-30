<template>
  <div class="non-current-data__panel">
    <div class="tw:flex tw:shrink-0 tw:flex-col tw:gap-2 tw:p-2">
      <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <template v-if="taskRunsStore.pickedIds.length > 0">
          <output class="tw:text-sm tw:font-semibold">
            {{
              t('workflow.pickedCount', {
                count: taskRunsStore.pickedIds.length,
              })
            }}
          </output>
          <UiButton
            size="sm"
            :aria-label="t('workflow.clearPickedRuns')"
            @click="clearPicks"
          >
            {{ t('workflow.clearPicked') }}
          </UiButton>
        </template>
        <PeriodFilterControl v-model="period" />
      </div>
      <UiTextField
        v-if="hasSearch"
        v-model="query"
        type="search"
        prepend-icon="mdi-magnify"
        clearable
        :aria-label="t('workflow.searchRuns')"
        :placeholder="t('workflow.searchRuns')"
      />
    </div>
    <div class="non-current-data__content">
      <!-- Important to have item-height as it greatly improves performance -->
      <UiVirtualList
        ref="list"
        height="100%"
        nav
        :class="{ 'tw:ps-4': hasMarks }"
        :aria-label="t('workflow.forecasts')"
        :item-key="(row) => row.key"
        :items="rows"
        :item-height="48"
        @click.capture="ignoreSecondClick"
      >
        <template #default="{ item: row, tabStop }">
          <h3
            v-if="row.kind === 'heading'"
            class="tw:m-0 tw:px-3 tw:pt-2 tw:pb-1 tw:text-sm tw:font-semibold tw:text-muted"
          >
            {{ row.label }}
          </h3>
          <UiButton
            v-else-if="row.kind === 'older'"
            class="tw:mx-2 tw:px-1 tw:self-start"
            variant="text"
            data-list-action
            :aria-expanded="isOlderExpanded"
            :append-icon="
              isOlderExpanded ? 'mdi-chevron-down' : 'mdi-chevron-right'
            "
            @click="isOlderExpanded = !isOlderExpanded"
          >
            {{ t('workflow.nonCurrent') }}
          </UiButton>
          <div
            v-else-if="row.kind === 'note'"
            class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:px-3 tw:py-2 tw:text-sm tw:text-muted"
          >
            <span>{{ row.text }}</span>
            <UiButton
              v-if="row.period"
              size="sm"
              variant="outlined"
              data-list-action
              @click="showPeriod(row.period, $event)"
            >
              {{ periodTitle(row.period) }}
            </UiButton>
          </div>
          <div v-else-if="row.kind === 'unknown'" class="tw:my-1 tw:mx-2">
            <UnknownRunRow
              :pick="row.pick"
              :tabbable="tabStop"
              @remove="removeUnknown(row.pick.taskRunId)"
              @retry="retryUnknownPicks"
            />
          </div>
          <div v-else class="tw:my-1 tw:mx-2">
            <ForecastSummary
              :task="row.run"
              :name="names.get(row.run.taskRunId)"
              :startTime="outputRange.outputStartTime"
              :endTime="outputRange.outputEndTime"
              :is-current-users-task="user.isCurrentUser(row.run.userId)"
              :outside-period="row.absence === 'outsidePeriod'"
              :no-data-here="row.absence === 'noDataHere'"
              :on-map="getOnMap(row)"
              :tabbable="tabStop"
              :key="row.run.taskRunId"
              v-model:expanded="expandedItems[row.run.taskRunId]"
              @toggled="keepFocus(row.run.taskRunId)"
              @choose-map="mapRunsStore.select(row.run.taskRunId)"
            />
          </div>
        </template>
      </UiVirtualList>
      <!-- They take 24px, of which the margin of the rows is 8 -->
      <UiScrollMarks
        v-model:shown="hasMarks"
        :aria-label="t('workflow.marks.runs')"
        :sections="sections"
        :list="list"
      />
    </div>
    <PanelRefreshFooter
      :timestamp="lastUpdatedTimestamp"
      :loading="isLoading"
      :failed="hasFailed"
      :label="t('sidePanel.refreshForecasts')"
      @refresh="refresh"
    />
  </div>
</template>
<script setup lang="ts">
import {
  UiScrollMarks,
  type UiScrollSection,
} from '@/components/ui/scroll-marks'
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import PanelRefreshFooter from '@/components/sidepanel/PanelRefreshFooter.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { RelativePeriod } from '@/lib/period'
import {
  formatPeriodTitle,
  relativePeriodOptions,
  type RelativePeriodOption,
} from '@/lib/period/options'
import {
  getTasksOutputTimeRange,
  sortTasks,
  type TaskRun,
} from '@/lib/taskruns'
import { getPanelRuns, searchRuns, SEARCH_FROM } from '@/lib/runs/panelRuns'
import { toHumanReadableDateTime } from '@/lib/date'

import { useCurrentUser } from '@/services/useCurrentUser'
import { useRunName } from '@/services/useRunName'
import { retryUnknownPicks } from '@/services/usePickedRuns'
import { systemTimeAuthority } from '@/services/system-time'
import { useTasksRuns } from '@/services/useTasksRuns'

import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useMapRunsStore } from '@/stores/mapRuns'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'

import ForecastSummary from './ForecastSummary.vue'
import UnknownRunRow from './UnknownRunRow.vue'
import PeriodFilterControl from '@/components/tasks/PeriodFilterControl.vue'
import { TaskStatus, type TopologyNode } from '@deltares/fews-pi-requests'
import { useTaskRunsStore, type UnknownPick } from '@/stores/taskRuns'

interface Props {
  topologyNode?: TopologyNode
}

const props = withDefaults(defineProps<Props>(), {})

const { t, locale } = useI18n()

const availableWorkflowsStore = useAvailableWorkflowsStore()
const taskRunsStore = useTaskRunsStore()
const taskRunColorsStore = useTaskRunColorsStore()
const mapRunsStore = useMapRunsStore()
const user = useCurrentUser()
const { getRunName, getRunNames } = useRunName()

const expandedItems = ref<Record<string, boolean>>({})
const isOlderExpanded = ref(true)

// Look 1 day back by default.
const period = ref<RelativePeriod | null>({
  startOffsetSeconds: -24 * 60 * 60,
  endOffsetSeconds: 0,
})

const {
  allTaskRuns,
  filteredTaskRuns,
  hasFailed,
  isLoading,
  lastUpdatedTimestamp,
  listPeriod,
  listNodeId,
  fetch: refreshTaskRuns,
} = useTasksRuns(period, availableWorkflowsStore.workflowIds, {
  topologyNodeId: () => props.topologyNode?.id,
  taskRunStatusIds: [
    TaskStatus.A, // Complete
    TaskStatus.B, // Partly Complete
    TaskStatus.C, // Complete
    TaskStatus.D, // Partly Successful
  ],
})

// The footer says when it failed
function refresh(): void {
  refreshTaskRuns().catch(() => {})
}

// Of the picked runs among them
watch(allTaskRuns, (runs) => taskRunsStore.renewTaskRuns(runs))

const runs = computed(() => {
  const groups = getPanelRuns(
    filteredTaskRuns.value,
    taskRunsStore.selectedTaskRuns,
  )
  const unlisted = getUnlistedMapRuns(Object.values(groups).flat())
  return { ...groups, older: [...groups.older, ...unlisted] }
})

/**
 * The runs on a map that no group holds, such as a current run that was chosen
 * and then replaced, outside the period of the list
 */
function getUnlistedMapRuns(listed: TaskRun[]): TaskRun[] {
  // Not before FEWS has answered
  if (lastUpdatedTimestamp.value === null) return []
  const ids = new Set(listed.map((run) => run.taskRunId))
  return [...mapRunsStore.shownIds].flatMap((id) =>
    id && !ids.has(id) ? (taskRunsStore.getTaskRunById(id) ?? []) : [],
  )
}
const listedIds = computed(
  () => new Set(allTaskRuns.value.map((run) => run.taskRunId)),
)

type Absence = 'outsidePeriod' | 'noDataHere'

/** Why the list does not hold a run. Not before FEWS has answered */
function getAbsence(run: TaskRun): Absence | undefined {
  const nodeId = props.topologyNode?.id
  if (listedIds.value.has(run.taskRunId)) return
  if (lastUpdatedTimestamp.value === null || listNodeId.value !== nodeId) return
  // FEWS lists the runs with data for the node, from the start of the period
  const offset = listPeriod.value?.startOffsetSeconds
  const isInPeriod =
    offset === undefined ||
    (run.dispatchTimestamp !== null &&
      run.dispatchTimestamp >=
        systemTimeAuthority.now().getTime() + offset * 1000)
  return nodeId && isInPeriod ? 'noDataHere' : 'outsidePeriod'
}
// The time axis of the bars has the picked runs and those of a map too, also
// outside the period of the list
const outputRange = computed(() =>
  getTasksOutputTimeRange([
    ...allTaskRuns.value,
    ...runs.value.picked,
    ...runs.value.older,
  ]),
)

const query = ref('')
watch(
  () => props.topologyNode?.id,
  () => (query.value = ''),
)
// Also while a search is on, so that it can be taken away
const hasSearch = computed(
  () => query.value !== '' || runs.value.older.length >= SEARCH_FROM,
)
const foundRuns = computed(() =>
  searchRuns(runs.value.older, query.value, (run) => [
    getRunName(run),
    run.whatIfScenario?.name,
    availableWorkflowsStore.byId(run.workflowId)?.description,
    // With the year; the name has the short one
    toHumanReadableDateTime(run.timeZeroTimestamp),
  ]),
)

type Row =
  | { kind: 'heading'; key: string; label: string }
  | { kind: 'older'; key: string }
  | { kind: 'note'; key: string; text: string; period?: RelativePeriodOption }
  | {
      kind: 'run'
      key: string
      run: TaskRun
      group: 'current' | 'picked' | 'older'
      absence?: Absence
    }
  | { kind: 'unknown'; key: string; pick: UnknownPick }

/** Apart from the keys of the other rows */
const runKey = (taskRunId: string) => `run:${taskRunId}`

/** When the list holds no older run at all: what there is to do about it */
function getNoOlderRow(): Row | undefined {
  // Not before FEWS has answered
  if (lastUpdatedTimestamp.value === null) return
  if (filteredTaskRuns.value.some((run) => !run.isCurrent)) return
  const seconds = listPeriod.value ? -listPeriod.value.startOffsetSeconds : null
  const key = 'no-older'
  if (seconds === null) {
    const isEmpty = filteredTaskRuns.value.length === 0
    const text = isEmpty
      ? t('workflow.noTasksToVisualize')
      : t('workflow.noOlderRun.all')
    return { kind: 'note', key, text }
  }
  const index = relativePeriodOptions.findIndex(
    (option) => option.numSecondsBack === seconds,
  )
  return {
    kind: 'note',
    key,
    text: t(`workflow.noOlderRun.${relativePeriodOptions[index]?.id}`),
    period: relativePeriodOptions[index + 1],
  }
}

/** The names of the controls of the rows */
const names = computed(() => {
  const { current, picked, older } = runs.value
  return getRunNames([...current, ...picked, ...older])
})

const rows = computed<Row[]>(() => {
  const { current, picked, older } = runs.value
  const list: Row[] = []
  function addRuns(group: 'current' | 'picked' | 'older', items: TaskRun[]) {
    for (const run of items) {
      const id = run.taskRunId
      const absence = group === 'current' ? undefined : getAbsence(run)
      list.push({ kind: 'run', key: runKey(id), run, group, absence })
    }
  }
  if (current.length > 0) {
    const label = t('workflow.alwaysShown')
    list.push({ kind: 'heading', key: 'heading-current', label })
    addRuns('current', current)
  }
  const { unknownPicks } = taskRunsStore
  if (picked.length > 0 || unknownPicks.length > 0) {
    const label = t('workflow.picked')
    list.push({ kind: 'heading', key: 'heading-picked', label })
    addRuns('picked', picked)
    for (const pick of unknownPicks) {
      list.push({ kind: 'unknown', key: runKey(pick.taskRunId), pick })
    }
  }
  if (older.length > 0) {
    list.push({ kind: 'older', key: 'older' })
    if (isOlderExpanded.value) {
      addRuns('older', foundRuns.value)
      if (foundRuns.value.length === 0) {
        const text = t('workflow.noMatchingRun', { query: query.value })
        list.push({ kind: 'note', key: 'no-match', text })
      }
    }
  }
  const noOlder = getNoOlderRow()
  if (noOlder) list.push(noOlder)
  return list
})

// A mark for each heading, with the number of runs that are listed below it
const hasMarks = ref<boolean>()
const sections = computed(() => {
  const headings: UiScrollSection[] = []
  let count = 0
  for (let index = rows.value.length - 1; index >= 0; index--) {
    const row = rows.value[index]
    if (row.kind === 'run' || row.kind === 'unknown') count++
    if (row.kind !== 'heading' && row.kind !== 'older') continue
    headings.unshift({
      id: row.key,
      index,
      label: row.kind === 'older' ? t('workflow.nonCurrent') : row.label,
      detail: count ? t('workflow.marks.runCount', count) : undefined,
    })
    count = 0
  }
  return headings
})

function periodTitle(option: RelativePeriodOption): string {
  return formatPeriodTitle(option.duration, t, locale.value)
}

/** The button that asked for a longer period, until that list is there */
let periodButton: EventTarget | null = null

function showPeriod(
  { numSecondsBack }: RelativePeriodOption,
  event: Event,
): void {
  periodButton = event.currentTarget
  period.value =
    numSecondsBack === null
      ? null
      : { startOffsetSeconds: -numSecondsBack, endOffsetSeconds: 0 }
}

// The button goes with the note once the longer list is there, and the focus
// of the keyboard goes to the older runs
watch(listPeriod, async () => {
  const button = periodButton
  periodButton = null
  if (!button || button !== document.activeElement) return
  await nextTick()
  // Still there, to ask for an even longer one
  if ((button as Element).isConnected) return
  const older = rows.value.findIndex((row) => row.kind === 'older')
  await list.value?.focusRow(Math.max(0, older))
})

/**
 * The second click of a double click would be on the row that moved under the
 * mouse.
 */
function ignoreSecondClick(event: MouseEvent): void {
  if (event.detail > 1) event.stopPropagation()
}

/**
 * Only picks can be on a map, and the current run to go back to it. There is a
 * choice when the page has a map and runs are picked.
 */
function getOnMap(row: Extract<Row, { kind: 'run' }>): boolean | undefined {
  const { current, picked } = runs.value
  if (!mapRunsStore.hasMap || picked.length === 0) return
  const { shownIds } = mapRunsStore
  // Also a run that the map keeps while a newer one is current
  if (shownIds.has(row.run.taskRunId)) return true
  if (row.group === 'older') return
  // Without a run the map shows the current one, when it is clear which
  const isOnlyCurrent =
    row.run.isCurrent &&
    [...current, ...picked].filter((run) => run.isCurrent).length === 1
  return isOnlyCurrent && shownIds.has(undefined)
}

async function clearPicks(): Promise<void> {
  const isKeyboard = document.activeElement?.matches(':focus-visible')
  for (const id of taskRunsStore.pickedIds) {
    taskRunColorsStore.releaseColor(id)
  }
  taskRunsStore.clearPicks()
  // The button goes, so the focus of the keyboard goes into the list
  if (!isKeyboard) return
  await nextTick()
  await list.value?.focusRow(0)
}

function removeUnknown(taskRunId: string): void {
  void keepFocus(taskRunId)
  taskRunsStore.removeUnknownPick(taskRunId)
  taskRunColorsStore.releaseColor(taskRunId)
}

const list = useTemplateRef('list')

/**
 * A run moves when it is picked or taken away, and the focus of the keyboard
 * would be lost: it follows the run, or else stays where it was.
 */
async function keepFocus(taskRunId: string): Promise<void> {
  const active = document.activeElement
  const card = active?.closest<HTMLElement>('[data-task-run-id]')
  const isKeyboard =
    card?.dataset.taskRunId === taskRunId && active?.matches(':focus-visible')
  if (!isKeyboard) return
  const place = () =>
    rows.value.findIndex((row) => row.key === runKey(taskRunId))
  const former = place()
  await nextTick()
  const index = place()
  const fallback = Math.min(former, rows.value.length - 1)
  await list.value?.focusRow(index === -1 ? fallback : index)
}

// The row of a run changes when FEWS answers after "Try again"
watch(
  () => taskRunsStore.unknownPicks,
  (picks, oldPicks) => {
    const failed = new Set(
      picks
        .filter(({ state }) => state === 'failed' || state === 'retrying')
        .map(({ taskRunId }) => taskRunId),
    )
    for (const { taskRunId } of oldPicks) {
      const isPicked = taskRunsStore.pickedIds.includes(taskRunId)
      if (isPicked && !failed.has(taskRunId)) void keepFocus(taskRunId)
    }
  },
)

// Only what FEWS answers now says which runs are current
const currentTasks = computed(() =>
  filteredTaskRuns.value.filter((run) => run.isCurrent).toSorted(sortTasks),
)

watch(
  currentTasks,
  (newCurrentTasks) => {
    taskRunsStore.setCurrentTaskRuns(newCurrentTasks)
  },
  { immediate: true },
)
</script>

<style scoped>
.non-current-data__panel {
  display: grid;
  /* Not wider than the panel for a long text that does not wrap */
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  height: 100%;
  overflow: hidden;
}

.non-current-data__content {
  overflow: hidden;
  position: relative;
}
</style>
