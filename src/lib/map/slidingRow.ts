/** Where an item of the row starts and ends, in px from the start of the row */
export interface RowItem {
  start: number
  end: number
}

/** Less than this of a control does not look like one that goes on */
const LEAST_PART = 24
/** What is cut off when the row has to end earlier */
const CUT = 24

/**
 * What to leave free after a row that slides, so that its end cuts through a
 * control. A row that ends between two controls looks complete.
 */
export function getCutInset(width: number, items: RowItem[]): number {
  const last = items.at(-1)
  if (!last || last.end <= width + 1) return 0
  const item = items.findLast(({ start }) => start < width - LEAST_PART)
  if (!item || width <= item.end - LEAST_PART) return 0
  return Math.max(0, width - (item.end - CUT))
}
