import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'

/** The titles of the value axes, which the charts library draws as one text */
const TITLES = {
  left: '[data-scale][data-position="left"] > g > text[text-anchor="start"]',
  right: '[data-scale][data-position="right"] > g > text[text-anchor="end"]',
}

/** Between the end of a title and a button */
const GAP = 4

/** Between the titles of the two value axes */
const TITLE_GAP = 8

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

/**
 * The room of two titles that share a row: what they need when that fits,
 * else half each, where a short one leaves its spare room to the other
 */
export function divideRoom(
  left: number,
  right: number,
  room: number,
): [number, number] {
  if (left + right <= room) return [left, right]
  const half = room / 2
  if (left <= half) return [left, room - left]
  if (right <= half) return [room - right, right]
  return [half, half]
}

const canvas = () => document.createElement('canvas').getContext('2d')
let context: ReturnType<typeof canvas>

/**
 * Ends the titles of the value axes before the buttons in the corner and at
 * the edge of the chart. Two titles that would meet move to the two edges and
 * share the row. Only on screen: the image of the chart is drawn again, with
 * the whole titles.
 */
export function useFittedAxisTitles(
  getPlot: () => SVGSVGElement | null | undefined,
  /** The element with the buttons in the corner */
  getCorner: () => HTMLElement | null | undefined,
) {
  /** The title as the plot drew it */
  function read(title: SVGTextElement) {
    const full = (title.dataset.fullTitle ??= title.textContent)
    const x = (title.dataset.ownX ??= title.getAttribute('x') ?? '')
    if (x) title.setAttribute('x', x)
    else title.removeAttribute('x')
    context!.font = getComputedStyle(title).font
    return {
      title,
      full,
      box: title.getBoundingClientRect(),
      width: context!.measureText(full).width,
    }
  }

  function write(title: SVGTextElement, full: string, room: number) {
    context!.font = getComputedStyle(title).font
    const text = fitAxisTitle(
      full,
      room,
      (value) => context!.measureText(value).width,
    )
    if (text !== title.textContent) title.textContent = text
  }

  function move(title: SVGTextElement, distance: number) {
    const x = Number(title.dataset.ownX) + distance
    title.setAttribute('x', `${x}`)
  }

  /** Where the row of a title ends: at the chart, or at a button on it */
  function getRowEnd(box: DOMRect, chart: DOMRect) {
    const starts = [...(getCorner()?.querySelectorAll('button') ?? [])]
      .map((button) => button.getBoundingClientRect())
      .filter(
        ({ top, bottom, right }) =>
          top < box.bottom - 1 && bottom > box.top + 1 && right > box.left,
      )
      .map(({ left }) => left - GAP)
    return Math.min(chart.right, ...starts)
  }

  function update() {
    const plot = getPlot()
    const chart = plot?.getBoundingClientRect()
    context ??= canvas()
    // Not laid out, e.g. next to a maximized chart
    if (!context || !chart?.width) return
    const [left, right] = [TITLES.left, TITLES.right].map((selector) => {
      const title = plot!.querySelector<SVGTextElement>(selector)
      return title ? read(title) : undefined
    })

    if (left && right) {
      const end = getRowEnd(left.box, chart)
      const fitsInPlace =
        right.box.right <= end &&
        right.box.right - right.width >= left.box.left + left.width + TITLE_GAP
      const [leftRoom, rightRoom] = fitsInPlace
        ? [left.width, right.width]
        : divideRoom(left.width, right.width, end - chart.left - TITLE_GAP)
      if (!fitsInPlace) {
        move(left.title, chart.left - left.box.left)
        move(right.title, end - right.box.right)
      }
      write(left.title, left.full, leftRoom)
      write(right.title, right.full, rightRoom)
    } else if (left) {
      write(left.title, left.full, getRowEnd(left.box, chart) - left.box.left)
    } else if (right) {
      write(right.title, right.full, right.box.right - chart.left)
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
