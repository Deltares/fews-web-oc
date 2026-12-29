import { defineStore } from 'pinia'
import { shallowRef } from 'vue'

/**
 * The numbers that the runs have in the charts that are open, by task run id.
 * The panels and the map show them, so that a run is the same one everywhere.
 */
export const useShownRunsStore = defineStore('shownRuns', () => {
  const numbersOfDisplay = shallowRef<Map<string, Map<string, number>>>(
    new Map(),
  )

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

  /** Undefined when no chart has the run, or when two have another number */
  function getNumber(taskRunId: string): number | undefined {
    const numbers = new Set(
      [...numbersOfDisplay.value.values()].flatMap(
        (runs) => runs.get(taskRunId) ?? [],
      ),
    )
    return numbers.size === 1 ? [...numbers][0] : undefined
  }

  return { setRuns, getNumber }
})
