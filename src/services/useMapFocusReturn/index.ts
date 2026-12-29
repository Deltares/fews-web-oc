import { onUnmounted, onUpdated } from 'vue'
import { useMap } from '@/services/useMap'

/**
 * A button that leaves with what it was for, such as Retry, would drop the
 * keyboard at the top of the page. It goes on at the map instead. To be used
 * inside the map, by the component that has the buttons, with both listeners on
 * an element around them.
 */
export function useMapFocusReturn() {
  const { map } = useMap()

  let focused: HTMLElement | undefined
  function onFocusin(event: FocusEvent) {
    focused = event.target as HTMLElement
  }
  // A button that is disabled during a retry loses the focus to nothing
  function onFocusout(event: FocusEvent) {
    if (event.relatedTarget) focused = undefined
  }

  function returnFocus() {
    if (!focused || focused.isConnected) return
    focused = undefined
    const { activeElement } = document
    if (activeElement && activeElement !== document.body) return
    map?.getCanvas().focus({ preventScroll: true })
  }
  onUpdated(returnFocus)
  onUnmounted(returnFocus)

  /** For a part that goes out of sight while it stays on the page */
  function returnFocusFrom(part: HTMLElement | null) {
    if (!part?.contains(document.activeElement)) return
    map?.getCanvas().focus({ preventScroll: true })
  }

  return { onFocusin, onFocusout, returnFocusFrom }
}
