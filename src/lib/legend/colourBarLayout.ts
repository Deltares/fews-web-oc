/** Widest and narrowest colour bar on the map, in pixels */
export const COLOUR_BAR_MAX_WIDTH = 250
export const COLOUR_BAR_MIN_WIDTH = 130

const MIN_PADDING = 8
const LABEL_GAP = 3

export type MeasureText = (text: string) => number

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
 * The colour stops of a bar. Its values are evenly spaced; a value that occurs
 * more than once gets one position, so its colours make a hard step.
 */
export function colourStops<T extends { lowerValue?: number; color?: string }>(
  colourMap: T[],
) {
  const values: number[] = []
  const indices = colourMap.map(({ lowerValue = 0 }) => {
    if (values.at(-1) !== lowerValue) values.push(lowerValue)
    return values.length - 1
  })
  const last = Math.max(1, values.length - 1)
  const stops = colourMap.map(({ color }, i) => ({
    offset: indices[i] / last,
    color,
  }))
  return { values, stops }
}

/**
 * Sizes a colour bar for the available width and picks the labels that fit.
 * The first and last label are always shown, others only when they do not
 * collide. Values are rounded only when the first and last do not fit.
 *
 * @param values value per position on the bar
 * @param measure width of a text in the label font
 * @param available width the legend may use
 */
export function layoutColourBar(
  values: number[],
  measure: MeasureText,
  available: number,
): ColourBarLayout {
  let layout = layoutLabels(values.map(String), measure, available)
  for (let digits = 12; digits >= 3 && !layout.fits; digits -= 1) {
    const texts = values.map((v) => String(Number(v.toPrecision(digits))))
    layout = layoutLabels(texts, measure, available)
  }
  const { fits: _fits, ...result } = layout
  return result
}

function layoutLabels(
  texts: string[],
  measure: MeasureText,
  available: number,
) {
  const widths = texts.map(measure)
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

  const width = padStart + barWidth + padEnd
  return {
    barWidth,
    padStart,
    padEnd,
    width,
    labels: shown.map((i) => ({ x: positions[i], text: texts[i] })),
    fits: width <= available && (last < 1 || end(0) + LABEL_GAP <= start(last)),
  }
}

/**
 * Where the elevation slider goes when the legend reaches below it: it starts
 * above the legend and its track gets shorter, so its top stays in place.
 *
 * @param base bottom of the slider without a legend, as a CSS length
 * @param legendBottom what the legend is placed above, as a CSS length
 * @param legendReach height of the legend above that, in pixels
 */
export function elevationSliderStyle(
  base: string,
  legendBottom: string,
  legendReach: number,
) {
  if (legendReach === 0) return { bottom: base }
  const lift = `max(0px, ${legendBottom} + ${legendReach}px - (${base}))`
  return {
    bottom: `calc(${base} + ${lift})`,
    '--elevation-slider-height': `max(100px, 200px - ${lift})`,
  }
}
