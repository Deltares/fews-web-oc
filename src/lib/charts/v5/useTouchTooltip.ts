import type { Plot, TooltipHandle } from '@deltares/fews-web-oc-charts'
import { useEventListener } from '@vueuse/core'
import { watch, type Ref, type ShallowRef } from 'vue'

export interface TouchTooltipOptions {
  /** Beside a mouse in a chart along time, so that it does not hide the line */
  mousePosition: () => 'top' | 'right'
}

/** In pixels, for a tooltip that is not drawn yet, which has only its edges */
const USUAL_HEIGHT = 160
const EMPTY_HEIGHT = 60
/** Between the tooltip and the finger, and the edge of the window */
const MARGINS = 14

/**
 * Keeps the tooltip of a plot away from a finger. It is above the finger, or
 * below it near the top of the window, but not beside it where the hand is. The
 * attribute `data-touch` gives it the style with the distance to the finger.
 */
export function useTouchTooltip(
  container: Readonly<Ref<HTMLElement | null>>,
  plot: Readonly<ShallowRef<Plot | undefined>>,
  tooltip: TooltipHandle,
  { mousePosition }: TouchTooltipOptions,
) {
  let position: 'top' | 'right' | 'bottom' | undefined
  let isTouch = false

  function getElement() {
    const ids = plot.value?.element.getAttribute('aria-describedby') ?? ''
    return ids
      .split(/\s+/)
      .map((id) => document.getElementById(id))
      .find((element) => element?.dataset.layer === 'tooltip')
  }

  function apply(next: NonNullable<typeof position>) {
    getElement()?.toggleAttribute('data-touch', isTouch)
    if (next === position) return
    position = next
    tooltip.update({ position })
  }

  // Before the plot has the event, so that it places the tooltip only once
  useEventListener(
    container,
    ['pointerdown', 'pointermove'],
    ({ pointerType, clientY }: PointerEvent) => {
      const wasTouch = isTouch
      isTouch = pointerType === 'touch'
      if (isTouch) {
        const drawn = getElement()?.offsetHeight ?? 0
        const height = drawn > EMPTY_HEIGHT ? drawn : USUAL_HEIGHT
        apply(clientY < height + MARGINS ? 'bottom' : 'top')
      } else if (wasTouch) {
        apply(mousePosition())
      }
    },
    { capture: true },
  )
  // Another plot has another tooltip
  watch([plot, mousePosition], () => apply(isTouch ? 'top' : mousePosition()), {
    flush: 'post',
  })
}
