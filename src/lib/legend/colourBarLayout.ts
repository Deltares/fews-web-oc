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
 * The first and last label are always shown. Values are rounded only when
 * those two do not fit, and never so far that two values read the same.
 *
 * @param values distinct value per position on the bar
 * @param measure width of a text in the label font
 * @param available width the legend may use
 */
export function layoutColourBar(
  values: number[],
  measure: MeasureText,
  available: number,
): ColourBarLayout {
  let texts = values.map(String)
  let layout = layoutLabels(texts, measure, available)
  let merges = false
  for (let digits = 12; digits >= 3 && !layout.fits; digits -= 1) {
    const rounded = values.map((v) => String(Number(v.toPrecision(digits))))
    merges = new Set(rounded).size < values.length
    if (merges) break
    texts = rounded
    layout = layoutLabels(texts, measure, available)
  }
  // Rather a shorter bar than labels that cannot be told apart
  if (merges) layout = layoutLabels(texts, measure, available, 0)
  const { fits: _fits, ...result } = layout
  return result
}

/** The narrowest legend that shows the first and last value as they are */
export function minLegendWidth(values: number[], measure: MeasureText) {
  const texts = values.map(String)
  const { padStart, padEnd } = layoutLabels(texts, measure, 0)
  const ends =
    values.length > 1
      ? (measure(texts[0]) + measure(texts.at(-1)!)) / 2 + LABEL_GAP
      : 0
  return padStart + Math.ceil(Math.max(COLOUR_BAR_MIN_WIDTH, ends)) + padEnd
}

function layoutLabels(
  texts: string[],
  measure: MeasureText,
  available: number,
  minBarWidth = COLOUR_BAR_MIN_WIDTH,
) {
  const widths = texts.map(measure)
  const padding = (width = 0) => Math.max(MIN_PADDING, Math.ceil(width / 2) + 4)
  const padStart = padding(widths[0])
  const padEnd = padding(widths.at(-1))
  const last = texts.length - 1
  // Never so short that the first and last label touch
  const ends =
    last > 0 ? Math.ceil((widths[0] + widths[last]) / 2) + LABEL_GAP : 0
  const barWidth = Math.max(
    minBarWidth || ends,
    Math.min(COLOUR_BAR_MAX_WIDTH, Math.floor(available - padStart - padEnd)),
  )

  const positions = texts.map(
    (_, i) => padStart + (last > 0 ? (i * barWidth) / last : 0),
  )
  const start = (i: number) => positions[i] - widths[i] / 2
  const end = (i: number) => positions[i] + widths[i] / 2

  const collides = (i: number, j: number) => end(i) + LABEL_GAP > start(j)
  const shown = last < 0 ? [] : pickAtRegularStep(last, collides)

  const width = padStart + barWidth + padEnd
  return {
    barWidth,
    padStart,
    padEnd,
    width,
    labels: shown.map((i) => ({ x: positions[i], text: texts[i] })),
    fits: width <= available && (last < 1 || !collides(0, last)),
  }
}

/**
 * The labels to show: every k-th value from the first, with the smallest k at
 * which they do not collide, and always the last. A larger k that ends on the
 * last value is preferred when it shows at most one label less.
 *
 * @param last index of the last value
 * @param collides whether the labels of two positions are too close
 */
function pickAtRegularStep(
  last: number,
  collides: (i: number, j: number) => boolean,
): number[] {
  if (last === 0) return [0]
  const select = (step: number) => {
    const indices: number[] = []
    for (let i = 0; i < last; i += step) {
      // Too close to the next one
      if (i + step < last && collides(i, i + step)) return undefined
      indices.push(i)
    }
    while (indices.length > 1 && collides(indices.at(-1)!, last)) indices.pop()
    return [...indices, last]
  }

  let step = 1
  let selection = select(step)
  while (!selection && step < last) selection = select(++step)
  // Only when the first and last collide, which the caller handles
  if (!selection) return [0, last]
  if (last % step === 0) return selection

  for (let even = step + 1; even <= last; even++) {
    if (last % even !== 0) continue
    const other = select(even)
    if (other && other.length >= selection.length - 1) return other
  }
  return selection
}
