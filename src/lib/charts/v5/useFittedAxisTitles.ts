import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'

/** The titles of the value axes, which the charts library draws as one text */
const TITLES = {
  left: '[data-scale][data-position="left"] > g > text[text-anchor="start"]',
  right: '[data-scale][data-position="right"] > g > text[text-anchor="end"]',
}

/** Between the end of a title and a button */
const GAP = 4

/** A unit at the end: "Water level (m NAP)" or "Discharge [m3/s]" */
const UNIT = /(\([^()]*\)|\[[^[\]]*\])$/

/**
 * A title that fits in `room`: cut off with "…", before the unit at its end
 * when there is room to keep that
 */
export function fitAxisTitle(
  title: string,
  room: number,
  getTextWidth: (text: string) => number,
): string {
  const fits = (text: string) => getTextWidth(text) <= room
  if (fits(title)) return title
  const cut = (name: string, end: string) => {
    const characters = [...name]
    for (let length = characters.length - 1; length >= 0; length--) {
      const text = `${characters.slice(0, length).join('').trimEnd()}…${end}`
      if (fits(text)) return text
    }
  }
  const match = UNIT.exec(title)
  const unit = match?.[1]
  if (unit) {
    const name = title.slice(0, match.index).trimEnd()
    const withUnit = cut(name, ` ${unit}`)
    if (withUnit) return withUnit
    if (fits(unit)) return unit
  }
  return cut(title, '') ?? '…'
}

const canvas = () => document.createElement('canvas').getContext('2d')
let context: ReturnType<typeof canvas>

/**
 * Ends the titles of the value axes before the buttons in the corner and at
 * the edge of the chart. Only on screen: the image of the chart is drawn
 * again, with the whole titles.
 */
export function useFittedAxisTitles(
  getPlot: () => SVGSVGElement | null | undefined,
  /** The element with the buttons in the corner */
  getCorner: () => HTMLElement | null | undefined,
) {
  function fit(title: SVGTextElement, side: keyof typeof TITLES) {
    const full = title.dataset.fullTitle ?? title.textContent
    const box = title.getBoundingClientRect()
    const chart = title.ownerSVGElement!.getBoundingClientRect()
    context ??= canvas()
    // Not laid out, e.g. next to a maximized chart
    if (!context || chart.width === 0) return
    const { font } = getComputedStyle(title)
    context.font = font
    const getTextWidth = (text: string) => context!.measureText(text).width

    let room = box.right - chart.left
    if (side === 'left') {
      // The buttons on the row of the title that it would reach
      const starts = [...(getCorner()?.querySelectorAll('button') ?? [])]
        .map((button) => button.getBoundingClientRect())
        .filter(
          ({ top, bottom, right }) =>
            top < box.bottom - 1 && bottom > box.top + 1 && right > box.left,
        )
        .map(({ left }) => left - GAP)
      room = Math.min(chart.right, ...starts) - box.left
    }
    const text = fitAxisTitle(full, room, getTextWidth)
    if (text === title.textContent) return
    title.dataset.fullTitle = full
    title.textContent = text
  }

  function update() {
    const plot = getPlot()
    for (const side of ['left', 'right'] as const) {
      for (const title of plot?.querySelectorAll<SVGTextElement>(
        TITLES[side],
      ) ?? []) {
        fit(title, side)
      }
    }
  }

  // Before the browser paints what the plot has drawn
  useMutationObserver(
    computed(() => getPlot() as unknown as HTMLElement | undefined),
    (mutations) => {
      const hasNewAxis = mutations.some(({ addedNodes }) =>
        [...addedNodes].some(
          (node) => node instanceof Element && node.matches('[data-scale]'),
        ),
      )
      if (hasNewAxis) update()
    },
    { childList: true, subtree: true },
  )
  // The buttons can come after the plot
  useResizeObserver(
    computed(() => getCorner()),
    update,
  )
  watch(getPlot, update, { flush: 'post' })
  onMounted(() => document.fonts?.addEventListener('loadingdone', update))
  onBeforeUnmount(() =>
    document.fonts?.removeEventListener('loadingdone', update),
  )
}
