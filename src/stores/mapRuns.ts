import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import type { TaskRun } from '@/lib/taskruns'

export interface PictureOfRun {
  /** Changes with the node, the layer and the T0 */
  key: string
  /**
   * Changes each time that the data of the picture is renewed: a rerun can
   * have the same T0, and nothing else tells of it
   */
  renewal: number
}

/** A map that can show a task run */
export interface MapOfRuns {
  /** Undefined while it shows the current run */
  getTaskRunId: () => string | undefined
  /** Without an id the map follows the current run */
  select: (taskRunId: string | undefined) => void
  /**
   * The current run that its picture is of, asked from FEWS. Undefined when
   * that is not clear
   */
  fetchCurrentRun?: () => Promise<TaskRun | undefined>
  /** What it shows of the current run, undefined while that is loading */
  getPicture?: () => PictureOfRun | undefined
  /** The kept picture B is on screen in place of the one of its run */
  isKeptShown?: () => boolean
}

/** The maps on the page, so the panel can say and choose what they show */
export const useMapRunsStore = defineStore('mapRuns', () => {
  const maps = shallowRef<readonly MapOfRuns[]>([])

  function addMap(map: MapOfRuns) {
    if (!maps.value.includes(map)) maps.value = [...maps.value, map]
  }

  function removeMap(map: MapOfRuns) {
    maps.value = maps.value.filter((other) => other !== map)
  }

  const hasMap = computed(() => maps.value.length > 0)
  const shownIds = computed(
    () => new Set(maps.value.map((map) => map.getTaskRunId())),
  )

  function select(taskRunId: string | undefined) {
    for (const map of maps.value) map.select(taskRunId)
  }

  return { maps, hasMap, shownIds, addMap, removeMap, select }
})
