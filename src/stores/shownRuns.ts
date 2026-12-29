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

  return { setRuns, getNumber }
})
