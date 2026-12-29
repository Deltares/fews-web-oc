import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

/** A run that a chart shows, without an id when FEWS does not tell it */
export interface RunOfChart {
  taskRunId?: string
  name: string
  t0: Date
}

interface ShownRuns {
  numbers: ReadonlyMap<string, number>
  runs: readonly RunOfChart[]
}

/**
 * The runs of the charts that are open, and the numbers that they have there, by
 * task run id. The panels and the map show the numbers, so that a run is the
 * same one everywhere.
 */
export const useShownRunsStore = defineStore('shownRuns', () => {
  const displays = shallowRef<ReadonlyMap<string, ShownRuns>>(new Map())
  const runs = computed(() =>
    [...displays.value.values()].flatMap((display) => display.runs),
  )

  function setRuns(
    displayId: string,
    numbers: readonly (readonly [taskRunId: string, number: number])[],
    runs: readonly RunOfChart[] = [],
  ) {
    const isEmpty = numbers.length === 0 && runs.length === 0
    if (isEmpty && !displays.value.has(displayId)) return
    const next = new Map(displays.value)
    if (isEmpty) next.delete(displayId)
    else next.set(displayId, { numbers: new Map(numbers), runs })
    displays.value = next
  }

  /**
   * Undefined when no chart has the run, when two number it differently, or
   * when a chart has another run with its number
   */
  function getNumber(taskRunId: string): number | undefined {
    const shown = [...displays.value.values()].flatMap(({ numbers }) => [
      ...numbers,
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

  return { runs, setRuns, getNumber }
})
