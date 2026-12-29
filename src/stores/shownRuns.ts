import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

/** A run that a chart shows by itself, not because it was picked */
export interface CurrentRunOfChart {
  taskRunId: string
  name: string
  t0: Date
}

/**
 * The numbers that the runs have in the charts that are open, by task run id.
 * The panels and the map show them, so that a run is the same one everywhere.
 */
export const useShownRunsStore = defineStore('shownRuns', () => {
  const numbersOfDisplay = shallowRef<Map<string, Map<string, number>>>(
    new Map(),
  )

  const currentRunsOfDisplay = shallowRef<
    ReadonlyMap<string, readonly CurrentRunOfChart[]>
  >(new Map())
  /** That the open charts show as the current ones */
  const currentRuns = computed(() => [
    ...new Map(
      [...currentRunsOfDisplay.value.values()]
        .flat()
        .map((run) => [run.taskRunId, run]),
    ).values(),
  ])

  function setCurrentRuns(
    displayId: string,
    runs: readonly CurrentRunOfChart[],
  ) {
    if (runs.length === 0 && !currentRunsOfDisplay.value.has(displayId)) return
    const next = new Map(currentRunsOfDisplay.value)
    if (runs.length > 0) next.set(displayId, runs)
    else next.delete(displayId)
    currentRunsOfDisplay.value = next
  }

  function setRuns(
    displayId: string,
    runs: readonly (readonly [taskRunId: string, number: number])[],
  ) {
    if (runs.length === 0 && !numbersOfDisplay.value.has(displayId)) return
    const next = new Map(numbersOfDisplay.value)
    if (runs.length > 0) next.set(displayId, new Map(runs))
    else next.delete(displayId)
    numbersOfDisplay.value = next
  }

  /**
   * Undefined when no chart has the run, when two number it differently, or
   * when a chart has another run with its number
   */
  function getNumber(taskRunId: string): number | undefined {
    const shown = [...numbersOfDisplay.value.values()].flatMap((runs) => [
      ...runs,
    ])
    const numbers = new Set(
      shown.flatMap(([id, number]) => (id === taskRunId ? number : [])),
    )
    if (numbers.size !== 1) return
    const [number] = numbers
    const isShared = shown.some(
      ([id, other]) => id !== taskRunId && other === number,
    )
    return isShared ? undefined : number
  }

  return { currentRuns, setCurrentRuns, setRuns, getNumber }
})
