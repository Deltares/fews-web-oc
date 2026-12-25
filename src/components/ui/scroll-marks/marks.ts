/** A transition in a list, such as the start of a day or a new letter */
export interface UiScrollSection {
  /** The index in the list of the first row of the section */
  index: number
  label: string
  /** The colour token of the mark, such as `warning` or `error` @default 'muted' */
  color?: string
}

/** What UiScrollMarks needs of its list; UiVirtualList exposes it */
export interface UiScrollMarksList {
  /** The element that scrolls */
  scroller: HTMLElement | null
  /** The height of all rows together, in px */
  size: number
  /** Where a row starts, in px from the first row */
  offsetOf: (index: number) => number
  scrollToIndex: (index: number, options: { align: 'start' }) => void
}

export interface UiScrollMark extends UiScrollSection {
  /** The distance from the top of the scrollbar, in px */
  top: number
}

/**
 * The marks for the sections, at their place along a scrollbar of `height` px.
 * A mark closer than `gap` px to the one before it is left out, so that each
 * can be pressed. Without anything to scroll there are none.
 */
export function placeMarks(
  sections: readonly UiScrollSection[],
  list: Pick<UiScrollMarksList, 'size' | 'offsetOf'>,
  height: number,
  gap: number,
): UiScrollMark[] {
  if (height <= 0 || list.size <= height) return []
  const marks: UiScrollMark[] = []
  for (const section of sections) {
    const top = (list.offsetOf(section.index) / list.size) * height
    const previous = marks.at(-1)
    if (!previous || top - previous.top >= gap) marks.push({ ...section, top })
  }
  return marks
}
