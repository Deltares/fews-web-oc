/** A rectangle in pixels */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface MarkerLabelOptions {
  /** Where the plot has the label */
  label: Box
  /** The line that the label is of */
  lineX: number
  plot: Box
  /** What lies on the plot, over everything that is drawn: the legend */
  cover: Box
  /** What the label has to stay clear of: other labels, lines and values */
  others: Box[]
}

/** Between a label and its line, and between a label and anything else */
const GAP = 4
/** To another line that the label can be past; further it seems to be of that */
const MAX_DISTANCE = 30

const overlaps = (a: Box, b: Box, gap = 0) =>
  a.x < b.x + b.width + gap &&
  b.x < a.x + a.width + gap &&
  a.y < b.y + b.height + gap &&
  b.y < a.y + a.height + gap

const contains = (outer: Box, inner: Box) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height

/**
 * Where the label of a time marker goes when the legend lies over it: beside
 * its own line at the nearest height where it is free, on the right when both
 * sides are, or else past the Now line close to it. The same place when the legend does not lie over it, and undefined
 * when there is no room for it.
 */
export function placeMarkerLabel({
  label,
  lineX,
  plot,
  cover,
  others,
}: MarkerLabelOptions): Pick<Box, 'x' | 'y'> | undefined {
  if (!overlaps(label, cover)) return { x: label.x, y: label.y }
  const taken = [cover, ...others]
  const { width, height } = label
  // The nearest free place touches something above or below it
  const heights = [
    label.y,
    ...taken.flatMap((box) => [box.y + box.height + GAP, box.y - height - GAP]),
  ].sort((a, b) => Math.abs(a - label.y) - Math.abs(b - label.y))
  const besideOf = (x: number) => [x + GAP, x - GAP - width]
  const findPlace = (sides: number[]) =>
    heights
      .flatMap((y) => sides.map((x) => ({ x, y, width, height })))
      .find(
        (box) =>
          contains(plot, box) &&
          (box.x > lineX || box.x + width < lineX) &&
          !taken.some((other) => overlaps(box, other, 2)),
      )
  // Past a line that is close to its own, such as the Now line
  const pastLines = others
    .filter((box) => box.width < 3 && Math.abs(box.x - lineX) <= MAX_DISTANCE)
    .flatMap((box) => besideOf(box.x))
    .sort((a, b) => Math.abs(a - lineX) - Math.abs(b - lineX))
  const place = findPlace(besideOf(lineX)) ?? findPlace(pastLines)
  return place && { x: place.x, y: place.y }
}
