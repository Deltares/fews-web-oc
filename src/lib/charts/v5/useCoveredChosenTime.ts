import { useMutationObserver } from '@vueuse/core'
import { computed, watch } from 'vue'

const CHOSEN = '[data-cross-section-callout]'
const READING = '[data-crosshair-label="x"]'

/**
 * Hides the label of the chosen time while that of the line of a finger is on
 * a part of it: half a time cannot be read. Its line stays, and so does the
 * place to drag it by.
 */
export function useCoveredChosenTime(
  getPlot: () => SVGSVGElement | null | undefined,
  isReading: () => boolean,
) {
  function update() {
    const plot = getPlot()
    const chosen = plot?.querySelector<SVGElement>(CHOSEN)
    if (!chosen) return
    const a = chosen.getBoundingClientRect()
    const b = plot!.querySelector(READING)?.getBoundingClientRect()
    const isCovered =
      isReading() && !!b && b.width > 0 && a.left < b.right && b.left < a.right
    chosen.style.opacity = isCovered ? '0' : ''
  }

  // Before the browser paints what the plot has drawn
  useMutationObserver(
    computed(() =>
      isReading() ? (getPlot() as unknown as HTMLElement) : undefined,
    ),
    (mutations) => {
      const isMoved = mutations.some(({ target }) =>
        (target as Element).matches(`${CHOSEN}, ${READING}`),
      )
      if (isMoved) update()
    },
    { subtree: true, attributeFilter: ['transform', 'display'] },
  )
  watch([getPlot, isReading], update, { flush: 'post' })
}
