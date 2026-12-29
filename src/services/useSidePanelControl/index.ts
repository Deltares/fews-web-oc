import { onUnmounted, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import type { SidePanelRequest, SidePanelType } from '@/lib/sidepanel'

interface SidePanelControl {
  availableTypes: () => SidePanelType[]
  open: (type: SidePanelType) => void
  push: (request: SidePanelRequest) => void
}

// The side panels are next to the displays, not around them, so a display
// cannot reach them with provide and inject.
const control = shallowRef<SidePanelControl | null>(null)

/** Lets displays open the side panels of the calling component. */
export function provideSidePanelControl(
  availableTypes: MaybeRefOrGetter<SidePanelType[]>,
  open: (type: SidePanelType) => void,
  push: (request: SidePanelRequest) => void,
): void {
  const provided: SidePanelControl = {
    availableTypes: () => toValue(availableTypes),
    open,
    push,
  }
  control.value = provided
  onUnmounted(() => {
    if (control.value === provided) control.value = null
  })
}

function canOpen(type: SidePanelType): boolean {
  return control.value?.availableTypes().includes(type) ?? false
}

function open(type: SidePanelType): void {
  if (canOpen(type)) control.value?.open(type)
}

/** Opens a panel on top of the open one, with a way back to it. */
function push(request: SidePanelRequest): void {
  if (canOpen(request.type)) control.value?.push(request)
}

/** Opens side panels from a display, when the page has them. */
export function useSidePanelControl() {
  return { canOpen, open, push }
}
