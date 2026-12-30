import { sortTasks, TaskRun } from '@/lib/taskruns'
import { useStorage } from '@vueuse/core'
import { isEqual } from 'lodash-es'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/** A picked run of which only the id is known, as it came in an address */
export interface UnknownPick {
  taskRunId: string
  /**
   * `retrying` is asked for once more, while all is shown as after the failure.
   * `gone` only when FEWS has answered, and does not have the run
   */
  state: 'loading' | 'failed' | 'retrying' | 'gone'
}

export const useTaskRunsStore = defineStore('taskRuns', () => {
  const currentTaskRuns = ref<TaskRun[]>([])
  const selectedTaskRuns = ref<TaskRun[]>([])
  /** Also picked, but not to ask charts and maps for */
  const unknownPicks = ref<UnknownPick[]>([])
  /**
   * The picked run that the maps show, for the next map and the address.
   * Undefined while they show the current run, whichever that is by then.
   */
  const mapRunId = ref<string>()
  /**
   * Current runs that a map was asked to show. A newer run takes their place
   * among the current ones, while the map keeps them.
   */
  const keptTaskRuns = ref<TaskRun[]>([])
  /** The picks that a map does not go to by itself */
  const idsLeftOffMaps = ref(new Set<string>())
  /**
   * Of a run the previous one, by their ids, as a search found it. Kept for the
   * tab: after a reload the address brings the picks back, but not which run
   * comes before which.
   */
  const previousRunIds = useStorage(
    'weboc-previous-runs-v1.0.0',
    new Map<string, string>(),
    globalThis.sessionStorage,
    { writeDefaults: false },
  )

  function getTaskRunById(taskRunId: string | undefined) {
    if (!taskRunId) return
    return (
      currentTaskRuns.value.find((tr) => tr.taskRunId === taskRunId) ??
      selectedTaskRuns.value.find((tr) => tr.taskRunId === taskRunId) ??
      keptTaskRuns.value.find((tr) => tr.taskRunId === taskRunId)
    )
  }

  function keepTaskRun(taskRun: TaskRun) {
    const isKept = keptTaskRuns.value.some(
      (tr) => tr.taskRunId === taskRun.taskRunId,
    )
    if (!isKept) keptTaskRuns.value.push({ ...taskRun })
  }

  /**
   * Picks a run or takes it away. With `leaveMaps` no map goes to a new pick:
   * it keeps what it shows.
   */
  function toggleTaskRun(taskRun: TaskRun, { leaveMaps = false } = {}) {
    const index = selectedTaskRuns.value.findIndex(
      (tr) => tr.taskRunId === taskRun.taskRunId,
    )
    idsLeftOffMaps.value.delete(taskRun.taskRunId)
    if (index === -1) {
      if (leaveMaps) idsLeftOffMaps.value.add(taskRun.taskRunId)
      unknownPicks.value = unknownPicks.value.filter(
        (pick) => pick.taskRunId !== taskRun.taskRunId,
      )
      selectedTaskRuns.value.push(taskRun)
    } else {
      selectedTaskRuns.value.splice(index, 1)
      if (mapRunId.value === taskRun.taskRunId) mapRunId.value = undefined
    }
  }

  /**
   * Picks the runs of an address, and only those. Of a run that is not known
   * yet the id is kept, see `unknownPicks`. No map goes to one by itself,
   * except to `mapId`.
   */
  function pickByIds(ids: string[], mapId: string | undefined) {
    const known = new Map(
      ids.flatMap((id) => {
        const run = getTaskRunById(id)
        return run ? [[id, { ...run }] as const] : []
      }),
    )
    unknownPicks.value = ids
      .filter((id) => !known.has(id))
      .map((taskRunId) => ({
        taskRunId,
        state: getUnknownPick(taskRunId)?.state === 'gone' ? 'gone' : 'loading',
      }))
    selectedTaskRuns.value = [...known.values()]
    idsLeftOffMaps.value = new Set(ids.filter((id) => id !== mapId))
    mapRunId.value = mapId
  }

  function getUnknownPick(taskRunId: string | undefined) {
    return unknownPicks.value.find((pick) => pick.taskRunId === taskRunId)
  }

  /** For the picks among these that are still not known */
  function setPickState(ids: readonly string[], state: UnknownPick['state']) {
    unknownPicks.value = unknownPicks.value.map((pick) =>
      ids.includes(pick.taskRunId) ? { ...pick, state } : pick,
    )
  }

  function removeUnknownPick(taskRunId: string) {
    unknownPicks.value = unknownPicks.value.filter(
      (pick) => pick.taskRunId !== taskRunId,
    )
    idsLeftOffMaps.value.delete(taskRunId)
    if (mapRunId.value === taskRunId) mapRunId.value = undefined
  }

  /** The picks that an answer tells of are known from now on */
  function learnUnknownPicks(taskRuns: TaskRun[]) {
    const learned = taskRuns.filter((run) => getUnknownPick(run.taskRunId))
    if (learned.length === 0) return
    const ids = new Set(learned.map((run) => run.taskRunId))
    unknownPicks.value = unknownPicks.value.filter(
      (pick) => !ids.has(pick.taskRunId),
    )
    selectedTaskRuns.value.push(...learned.map((run) => ({ ...run })))
  }

  /**
   * A copy that an answer does not hold, while it has another current run of
   * the same workflow, is replaced by that one. What-if runs can be current
   * next to each other.
   */
  function dropReplacedCurrent(copies: TaskRun[], taskRuns: TaskRun[]) {
    const ids = new Set(taskRuns.map((run) => run.taskRunId))
    const workflows = new Set(
      taskRuns
        .filter((run) => run.isCurrent && !run.isWhatIf)
        .map((run) => run.workflowId),
    )
    for (const [index, copy] of copies.entries()) {
      const isReplaced =
        copy.isCurrent &&
        !copy.isWhatIf &&
        !ids.has(copy.taskRunId) &&
        workflows.has(copy.workflowId)
      if (isReplaced) copies[index] = { ...copy, isCurrent: false }
    }
  }

  function renewCopies(copies: TaskRun[], taskRuns: TaskRun[]) {
    if (copies.length === 0) return
    dropReplacedCurrent(copies, taskRuns)
    for (const taskRun of taskRuns) {
      const index = copies.findIndex((tr) => tr.taskRunId === taskRun.taskRunId)
      if (index === -1) continue
      const copy = copies[index]
      const renewed = {
        ...copy,
        ...taskRun,
        // Not every request looks the scenario up
        whatIfScenario: taskRun.whatIfScenario ?? copy.whatIfScenario,
      }
      if (!isEqual(renewed, copy)) copies[index] = renewed
    }
  }

  /**
   * A picked or kept run is a copy. Takes over what a newer answer says of it,
   * e.g. that it is no longer current. A copy that says the same is left alone.
   */
  function renewTaskRuns(taskRuns: TaskRun[]) {
    learnUnknownPicks(taskRuns)
    renewCopies(selectedTaskRuns.value, taskRuns)
    renewCopies(keptTaskRuns.value, taskRuns)
  }

  function setCurrentTaskRuns(taskRuns: TaskRun[]) {
    currentTaskRuns.value = taskRuns
    dropReplacedCurrent(keptTaskRuns.value, taskRuns)
  }

  function taskRunIsSelected(taskRun: TaskRun) {
    return selectedTaskRuns.value.some(
      (tr) => tr.taskRunId === taskRun.taskRunId,
    )
  }

  function clearSelectedTaskRuns() {
    // Avoid unnecessary reactivity
    if (selectedTaskRuns.value.length === 0) return
    if (selectedTaskRuns.value.some((run) => run.taskRunId === mapRunId.value))
      mapRunId.value = undefined
    selectedTaskRuns.value = []
    idsLeftOffMaps.value = new Set(
      unknownPicks.value.map((pick) => pick.taskRunId),
    )
  }

  /** Also those of which only the id is known */
  function clearPicks() {
    unknownPicks.value = []
    mapRunId.value = undefined
    clearSelectedTaskRuns()
  }

  const sortedCurrentTaskRuns = computed(() =>
    currentTaskRuns.value.toSorted(sortTasks),
  )

  const sortedSelectedTaskRuns = computed(() =>
    selectedTaskRuns.value.toSorted(sortTasks),
  )

  // The same list while it has the same ids: the charts ask again for another
  const selectedTaskRunIds = computed<string[]>((previous) => {
    const ids = sortedSelectedTaskRuns.value.map((taskRun) => taskRun.taskRunId)
    return previous?.join() === ids.join() ? previous : ids
  })

  /** All picks, in the order in which they were picked */
  const pickedIds = computed<string[]>((previous) => {
    const ids = [...selectedTaskRuns.value, ...unknownPicks.value].map(
      (pick) => pick.taskRunId,
    )
    return previous?.join() === ids.join() ? previous : ids
  })

  /** FEWS is asked for the first time which runs the picks of an address are */
  const isLoadingPicks = computed(() =>
    unknownPicks.value.some((pick) => pick.state === 'loading'),
  )

  /** The picked runs that a map goes to by itself */
  const mapTaskRunIds = computed<string[]>((previous) => {
    const ids = selectedTaskRunIds.value.filter(
      (id) => !idsLeftOffMaps.value.has(id),
    )
    return previous?.join() === ids.join() ? previous : ids
  })

  return {
    currentTaskRuns,
    selectedTaskRuns,
    selectedTaskRunIds,
    unknownPicks,
    pickedIds,
    isLoadingPicks,
    mapRunId,
    mapTaskRunIds,
    previousRunIds,
    sortedCurrentTaskRuns,
    sortedSelectedTaskRuns,
    getTaskRunById,
    getUnknownPick,
    pickByIds,
    setPickState,
    removeUnknownPick,
    keepTaskRun,
    renewTaskRuns,
    setCurrentTaskRuns,
    taskRunIsSelected,
    toggleTaskRun,
    clearSelectedTaskRuns,
    clearPicks,
  }
})
