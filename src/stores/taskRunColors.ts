import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useTaskRunColorsStore = defineStore('taskRunColors', () => {
  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const colorMap = ref<Map<string, string>>(new Map())
  const colors = ref<string[]>([])
  /** Runs that asked for a colour before FEWS had sent the colours */
  const waiting = new Set<string>()

  /**
   * The colour that the fewest runs have, so a colour is used twice only when
   * there are more runs than colours. Of equal ones the last of FEWS first.
   */
  function getNextColor(): string | undefined {
    const used = [...colorMap.value.values()]
    const count = (color: string) => used.filter((c) => c === color).length
    return colors.value.toReversed().toSorted((a, b) => count(a) - count(b))[0]
  }

  /** A run keeps the colour that it has */
  function assignColor(taskRunId: string) {
    if (colorMap.value.has(taskRunId)) return
    const color = getNextColor()
    if (color) colorMap.value.set(taskRunId, color)
    else waiting.add(taskRunId)
  }

  /** For a run that is no longer picked */
  function releaseColor(taskRunId: string) {
    colorMap.value.delete(taskRunId)
    waiting.delete(taskRunId)
  }

  function getColor(taskRunId: string): undefined | string {
    return colorMap.value.get(taskRunId)
  }

  function hasColor(taskRunId: string): boolean {
    return colorMap.value.has(taskRunId)
  }

  function clearColors() {
    colorMap.value.clear()
    waiting.clear()
  }

  function setColorMap(newMap: Map<string, string>) {
    colorMap.value = newMap
  }

  async function fetchColors(): Promise<void> {
    const piProvider = new PiWebserviceProvider(baseUrl, {
      transformRequestFn: createTransformRequestFn(),
    })
    try {
      const response = await piProvider.getColors()
      if (response.colors) {
        colors.value = response.colors.flatMap(({ color }) => color || [])
        const asked = [...waiting]
        waiting.clear()
        asked.forEach(assignColor)
      }
    } catch (error) {
      console.error('Failed to fetch task run colors.', error)
    }
  }

  void fetchColors()

  return {
    colors,
    colorMap,
    assignColor,
    fetchColors,
    getColor,
    hasColor,
    releaseColor,
    clearColors,
    setColorMap,
  }
})
