import type { ColourScale } from '@/stores/colourScales'
import type { MaybeRefOrGetter, ShallowRef } from 'vue'
import { ref, toValue, watchEffect } from 'vue'

export interface UseColourScalesReturn {
  currentScale: ShallowRef<ColourScale | undefined>
  currentScales: ShallowRef<ColourScale[]>
}

export function useColourScales(
  currentIds: MaybeRefOrGetter<string[]>,
  scales: MaybeRefOrGetter<Record<string, ColourScale>>,
): UseColourScalesReturn {
  const currentScale = ref<ColourScale | undefined>(undefined)
  const currentScales = ref<ColourScale[]>([])

  // The style that the user chose, also on the next layer that has it
  let chosenStyleId: string | undefined
  let assigned: ColourScale | undefined

  watchEffect(() => {
    const _currentIds = toValue(currentIds)
    const _scales = toValue(scales)
    const updatedScales = _currentIds.map((id) => _scales[id])
    // Set from outside: by the user
    if (currentScale.value !== assigned) {
      chosenStyleId = currentScale.value?.styleId
    }
    const chosen = updatedScales.find(
      (scale) => scale && scale.styleId === chosenStyleId,
    )
    currentScale.value = chosen ?? updatedScales[0]
    assigned = currentScale.value
    currentScales.value = updatedScales
  })

  return {
    currentScale,
    currentScales,
  }
}
