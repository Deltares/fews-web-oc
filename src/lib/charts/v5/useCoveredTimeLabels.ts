import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import { computed, watch } from 'vue'

const LABELS = '[data-time-marker-label]'
const LAYER = 'time-marker-labels'

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * Hides the labels of T0 that would be partly behind the legend on the plot.
 * The legend is below the first row of labels in the plot, but a T0 that makes
 * way for Now can be lower. Now is always named, so its label is never hidden.
 * The plot does not know of the legend; the lines stay.
 */
export function useCoveredTimeLabels(
  getPlot: () => SVGSVGElement | null | undefined,
  /** The legend, when it lies on the plot */
  getCover: () => Element | null | undefined,
  /** Changes with the place of the legend, and when it comes or goes */
  getCoverPlace: () => unknown,
) {
  function update() {
    const cover = getCover()?.getBoundingClientRect()
    for (const label of getPlot()?.querySelectorAll(LABELS) ?? []) {
      const isCovered =
        !!cover && overlaps(label.getBoundingClientRect(), cover)
      label.setAttribute('visibility', isCovered ? 'hidden' : 'visible')
    }
  }

  // Before the browser paints what the plot has drawn
  useMutationObserver(
    computed(() => getPlot() as unknown as HTMLElement | undefined),
    (mutations) => {
      const isMoved = mutations.some(({ target }) => {
        const layer = (target as Element).closest<SVGElement>('[data-layer]')
        return layer?.dataset.layer === LAYER
      })
      if (isMoved) update()
    },
    { childList: true, subtree: true, attributeFilter: ['transform'] },
  )
  useResizeObserver(
    computed(() => {
      // The element itself is not reactive
      getCoverPlace()
      return getCover() as HTMLElement | null | undefined
    }),
    update,
  )
  watch([getPlot, getCover, getCoverPlace], update, { flush: 'post' })
}
