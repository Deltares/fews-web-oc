/**
 * A click hides or shows a series, with Alt it shows only that one. The same
 * for Enter: not every browser gives the click of a key its modifiers.
 */
export function useLegendActions(toggle: () => void, isolate: () => void) {
  return {
    onClick(event: MouseEvent) {
      if (event.altKey) isolate()
      else toggle()
    },
    onKeydown(event: KeyboardEvent) {
      if (event.key !== 'Enter' || !event.altKey) return
      event.preventDefault()
      event.stopPropagation()
      isolate()
    },
  }
}
