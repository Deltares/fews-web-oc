/** Widest and narrowest colour bar on the map, in pixels */
export const COLOUR_BAR_MAX_WIDTH = 250
export const COLOUR_BAR_MIN_WIDTH = 130

const MIN_PADDING = 8
const LABEL_GAP = 8

export interface ColourBarLayout {
  /** Width of the bar itself */
  barWidth: number
  /** Room left and right of the bar, for half of the first and last label */
  padStart: number
  padEnd: number
  /** Total width: the bar with its padding */
  width: number
  labels: { x: number; text: string }[]
}

/**
 * Sizes a colour bar for the available width and picks the labels that fit.
 * The colours are evenly spaced, one stop per value. The first and last label
 * are always shown, others only when they do not collide.
 *
 * @param texts label per colour stop
 * @param charWidth width of one digit in the label font
 * @param available width the legend may use
 */
export function layoutColourBar(
  texts: string[],
  charWidth: number,
  available: number,
): ColourBarLayout {
  const widths = texts.map((text) => text.length * charWidth)
  const padding = (width = 0) => Math.max(MIN_PADDING, Math.ceil(width / 2) + 4)
  const padStart = padding(widths[0])
  const padEnd = padding(widths.at(-1))
  const barWidth = Math.max(
    COLOUR_BAR_MIN_WIDTH,
    Math.min(COLOUR_BAR_MAX_WIDTH, Math.floor(available - padStart - padEnd)),
  )

  const last = texts.length - 1
  const positions = texts.map(
    (_, i) => padStart + (last > 0 ? (i * barWidth) / last : 0),
  )
  const start = (i: number) => positions[i] - widths[i] / 2
  const end = (i: number) => positions[i] + widths[i] / 2

  const shown = texts.length > 0 ? [0] : []
  for (let i = 1; i < last; i++) {
    if (
      start(i) >= end(shown.at(-1)!) + LABEL_GAP &&
      end(i) <= start(last) - LABEL_GAP
    ) {
      shown.push(i)
    }
  }
  if (last > 0) shown.push(last)

  return {
    barWidth,
    padStart,
    padEnd,
    width: padStart + barWidth + padEnd,
    labels: shown.map((i) => ({ x: positions[i], text: texts[i] })),
  }
}
