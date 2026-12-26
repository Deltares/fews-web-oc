import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import { computed, watch } from 'vue'
import {
  placeMarkerLabel,
  type Box,
  type MarkerLabelOptions,
} from './markerLabelPlace'

/** What has a place that a label must keep clear of */
const OTHERS = [
  '[data-current-time-label]',
  '[data-current-time-line]',
  '[data-cross-section-entry]',
  '[data-cross-section-callout]',
  // The names of the levels
  '[data-layer="marks"] text',
  // Those of other markers
  '[data-time-marker] > *',
  '[data-time-marker-label]',
].join()
const LAYERS = new Set(['time-marker-labels', 'cross-section-select', 'marks'])

const toBox = ({ x, y, width, height }: DOMRect): Box => ({
  x,
  y,
  width,
  height,
})
const getBox = (element: Element) => toBox(element.getBoundingClientRect())

/**
 * Keeps the labels of the time markers, T0, from behind the legend that lies
 * on the plot. The plot places them clear of everything it draws itself, but
 * does not know of the legend, and has no option for it.
 */
export function useMarkerLabels(
  getPlot: () => SVGSVGElement | null | undefined,
  /** The legend, when it lies on the plot */
  getCover: () => Element | null | undefined,
  /** Changes with the place of the legend */
  getCoverPlace: () => unknown,
) {
  /** Where the plot has put them; it draws new ones for each change */
  const places = new WeakMap<Element, { x: number; y: number }>()

  /** Moves one label; `scale` is of the pixels of the plot to those shown */
  function placeLabel(
    label: SVGTextElement,
    svg: SVGSVGElement,
    {
      plot,
      cover,
      others,
    }: Pick<MarkerLabelOptions, 'plot' | 'cover'> & {
      others: Element[]
    },
    scale: number,
  ) {
    const id = label.dataset.timeMarkerLabel
    const isOwn = (element: Element) =>
      element === label ||
      element.closest<SVGElement>('[data-time-marker]')?.dataset.timeMarker ===
        id
    const line = [
      ...svg.querySelectorAll<SVGLineElement>('[data-time-marker] line'),
    ].find(isOwn)
    if (!line) return
    const drawn = {
      x: Number(label.getAttribute('x')),
      y: Number(label.getAttribute('y')),
    }
    const original = places.get(label) ?? drawn
    places.set(label, original)
    const box = getBox(label)
    const wanted = {
      ...box,
      x: box.x + (original.x - drawn.x) / scale,
      y: box.y + (original.y - drawn.y) / scale,
    }
    const next = placeMarkerLabel({
      label: wanted,
      lineX: getBox(line).x,
      plot,
      cover,
      others: others.filter((other) => !isOwn(other)).map(getBox),
    })
    label.setAttribute('visibility', next ? 'visible' : 'hidden')
    if (!next) return
    label.setAttribute('x', `${original.x + (next.x - wanted.x) * scale}`)
    label.setAttribute('y', `${original.y + (next.y - wanted.y) * scale}`)
  }

  function place() {
    const svg = getPlot()
    const background = svg?.querySelector(':scope > rect:not([data-layer])')
    if (!svg || !background) return
    const labels = svg.querySelectorAll<SVGTextElement>(
      '[data-time-marker-label]',
    )
    // The page can be scaled
    const scale = svg.width.baseVal.value / svg.getBoundingClientRect().width
    if (labels.length === 0 || !Number.isFinite(scale) || scale === 0) return
    const legend = getCover()
    const options = {
      plot: getBox(background),
      cover: legend ? getBox(legend) : { x: 0, y: 0, width: 0, height: 0 },
      others: [...svg.querySelectorAll(OTHERS)],
    }
    for (const label of labels) placeLabel(label, svg, options, scale)
  }

  // Before the browser paints what the plot has drawn
  useMutationObserver(
    computed(() => getPlot() as unknown as HTMLElement | undefined),
    (mutations) => {
      const isMoved = mutations.some(({ target }) => {
        const layer = (target as Element).closest<SVGElement>('[data-layer]')
        return LAYERS.has(layer?.dataset.layer ?? '')
      })
      if (isMoved) place()
    },
    { childList: true, subtree: true, attributeFilter: ['transform'] },
  )
  useResizeObserver(
    computed(() => getCover() as HTMLElement | null | undefined),
    place,
  )
  watch([getPlot, getCover, getCoverPlace], place, { flush: 'post' })
}
