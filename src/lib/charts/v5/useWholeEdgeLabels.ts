import { useMutationObserver } from '@vueuse/core'
import { computed, watch } from 'vue'

const AXIS = '[data-scale][data-position="bottom"]'
/** Between a label that is moved and the one before it */
const LEAST_GAP = 2

export interface LabelSpan {
  left: number
  right: number
}

/**
 * How far the last label has to move to end at `edge`, or undefined when it
 * would then touch the one before it
 */
export function getShiftToFit(
  last: LabelSpan,
  before: LabelSpan | undefined,
  edge: number,
): number | undefined {
  const shift = Math.min(0, edge - last.right)
  if (shift === 0) return 0
  return before && last.left + shift < before.right + LEAST_GAP
    ? undefined
    : shift
}

/**
 * Keeps the last label of the time axis whole. It is centred below its line,
 * so in a plot with a small margin at its end half of it can be outside the
 * chart. Only on screen: the image of the chart is drawn again.
 */
export function useWholeEdgeLabels(
  getPlot: () => SVGSVGElement | null | undefined,
) {
  function update() {
    const plot = getPlot()
    const edge = plot?.getBoundingClientRect().right
    const axis = plot?.querySelector(AXIS)
    // Not laid out, e.g. next to a maximized chart
    if (!edge || !axis) return
    const rows = new Map<number, { text: SVGTextElement; box: DOMRect }[]>()
    for (const text of axis.querySelectorAll<SVGTextElement>('text')) {
      if (!text.textContent) continue
      const box = text.getBoundingClientRect()
      const top = Math.round(box.top)
      rows.set(top, [...(rows.get(top) ?? []), { text, box }])
    }
    for (const row of rows.values()) {
      const [last, before] = row.toSorted((a, b) => b.box.right - a.box.right)
      const shift = getShiftToFit(last.box, before?.box, edge)
      // The plot itself uses the attribute, for labels behind another one
      if (shift === undefined) last.text.style.visibility = 'hidden'
      else if (shift < 0) last.text.setAttribute('dx', `${shift}`)
    }
  }

  // Before the browser paints what the plot has drawn
  useMutationObserver(
    computed(() => getPlot() as unknown as HTMLElement | undefined),
    (mutations) => {
      const hasNewAxis = mutations.some(({ addedNodes }) =>
        [...addedNodes].some(
          (node) => node instanceof Element && node.matches(AXIS),
        ),
      )
      if (hasNewAxis) update()
    },
    { childList: true, subtree: true },
  )
  watch(getPlot, update, { flush: 'post' })
}
