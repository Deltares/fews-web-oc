import { onUnmounted, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import type { SidePanelType } from '@/lib/sidepanel'

interface SidePanelControl {
  availableTypes: () => SidePanelType[]
  open: (type: SidePanelType) => void
}

// The side panels are next to the displays, not around them, so a display
// cannot reach them with provide and inject.
const control = shallowRef<SidePanelControl | null>(null)

/** Lets displays open the side panels of the calling component. */
export function provideSidePanelControl(
  availableTypes: MaybeRefOrGetter<SidePanelType[]>,
  open: (type: SidePanelType) => void,
): void {
  const provided: SidePanelControl = {
    availableTypes: () => toValue(availableTypes),
    open,
  }
  control.value = provided
  onUnmounted(() => {
    if (control.value === provided) control.value = null
  })
}

/** Opens side panels from a display, when the page has them. */
export function useSidePanelControl() {
  function canOpen(type: SidePanelType): boolean {
    return control.value?.availableTypes().includes(type) ?? false
  }

  function open(type: SidePanelType): void {
    if (canOpen(type)) control.value?.open(type)
  }

  return { canOpen, open }
}
