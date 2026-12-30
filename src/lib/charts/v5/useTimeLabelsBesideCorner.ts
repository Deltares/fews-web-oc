import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import { computed, watch } from 'vue'

const LAYERS = new Set(['current-time', 'time-marker-labels'])
/** Now goes first: it is always named, and T0 can give way */
const NOW_LABEL = '[data-current-time-label]'
const RUN_LABEL = '[data-time-marker-label]'
const NOW_LINE = '[data-current-time-line]'
const RUN_LINES = '[data-time-marker] line'

/** Between a label and a button, a line or another label */
const GAP = 3
/** So far from its line a label no longer says what the line is */
const FARTHEST = 48
/** Now always shows, so it can go past the line of T0 */
const FARTHEST_NOW = 80

interface Span {
  left: number
  right: number
}

/**
 * How far a label has to move to the left to end before `edge`, without a line
 * through it and clear of the labels that have their place. Undefined when that
 * is too far from its line.
 */
export function getMoveBefore(
  edge: number,
  label: Span,
  lines: number[],
  placed: Span[],
  farthest = FARTHEST,
): number | undefined {
  const width = label.right - label.left
  const obstacles = [
    ...lines.map((x) => ({ left: x, right: x })),
    ...placed,
  ].toSorted((a, b) => b.right - a.right)
  let right = Math.min(label.right, edge - GAP)
  for (const obstacle of obstacles) {
    const isFree =
      right + GAP <= obstacle.left || right - width >= obstacle.right
    if (!isFree) right = obstacle.left - GAP
  }
  const move = right - label.right
  return move < -farthest ? undefined : move
}

/**
 * Keeps the labels of Now and T0 clear of the buttons in the corner, where the
 * plot goes on below these. The plot does not know of the buttons. A label that
 * is partly behind one moves to the left of it, over to the other side of its
 * line when needed. Only on screen: the image of the chart is drawn again.
 */
export function useTimeLabelsBesideCorner(
  /** The plot, when it goes on below the buttons */
  getPlot: () => SVGSVGElement | null | undefined,
  /** The element with the buttons in the corner */
  getCorner: () => HTMLElement | null | undefined,
) {
  function update() {
    const plot = getPlot()
    if (!plot) return
    const icons = [
      ...(getCorner()?.querySelectorAll('button svg, button i') ?? []),
    ]
      .map((icon) => icon.getBoundingClientRect())
      .filter(({ width }) => width > 0)
    const getLines = (selector: string) =>
      [...plot.querySelectorAll(selector)].flatMap((line) => {
        const { left, height } = line.getBoundingClientRect()
        return height > 0 ? [left] : []
      })
    const nowLines = getLines(NOW_LINE)
    const lines = [...nowLines, ...getLines(RUN_LINES)]
    const placed: (Span & Pick<DOMRect, 'top' | 'bottom'>)[] = []
    const labels = [NOW_LABEL, RUN_LABEL].flatMap((selector) => [
      ...plot.querySelectorAll<SVGGraphicsElement>(selector),
    ])
    for (const label of labels) {
      label.style.translate = ''
      label.style.visibility = ''
      const box = label.getBoundingClientRect()
      if (box.width === 0) continue
      const covering = icons.filter(
        ({ top, bottom, left, right }) =>
          top < box.bottom &&
          bottom > box.top &&
          left - GAP < box.right &&
          right > box.left,
      )
      const beside = placed.filter(
        ({ top, bottom }) => top < box.bottom && bottom > box.top,
      )
      const isOnPlaced = beside.some(
        ({ left, right }) => left < box.right && right > box.left,
      )
      let move: number | undefined = 0
      if (covering.length > 0 || isOnPlaced) {
        const edge = Math.min(Infinity, ...covering.map(({ left }) => left))
        move = label.matches(NOW_LABEL)
          ? // Better a line of T0 through it than behind a button
            (getMoveBefore(edge, box, lines, beside, FARTHEST_NOW) ??
            getMoveBefore(edge, box, nowLines, beside, FARTHEST_NOW))
          : getMoveBefore(edge, box, lines, beside)
      }
      if (move === undefined && label.matches(RUN_LABEL)) {
        label.style.visibility = 'hidden'
        continue
      }
      const by = move ?? 0
      if (by !== 0) label.style.translate = `${by}px`
      const { top, bottom } = box
      placed.push({ left: box.left + by, right: box.right + by, top, bottom })
    }
  }

  // Before the browser paints what the plot has drawn
  useMutationObserver(
    computed(() => getPlot() as unknown as HTMLElement | undefined),
    (mutations) => {
      const isMoved = mutations.some(({ target }) => {
        const layer = (target as Element).closest<SVGElement>('[data-layer]')
        return LAYERS.has(layer?.dataset.layer ?? '')
      })
      if (isMoved) update()
    },
    {
      childList: true,
      subtree: true,
      attributeFilter: ['transform', 'x', 'display'],
    },
  )
  // The buttons can come after the plot
  useResizeObserver(
    computed(() => getCorner()),
    update,
  )
  watch(
    getPlot,
    (_plot, before) => {
      for (const label of before?.querySelectorAll<SVGGraphicsElement>(
        `${NOW_LABEL}, ${RUN_LABEL}`,
      ) ?? []) {
        label.style.translate = ''
        label.style.visibility = ''
      }
      update()
    },
    { flush: 'post' },
  )
}
