import type { UiIconColor } from '../icon/icon'

/** A transition in a list, such as the start of a day or a new letter */
export interface UiScrollSection {
  /** Unique, and the same when the list changes */
  id: string
  /** The index in the list of the first row of the section */
  index: number
  label: string
  /** More about the section, shown after the label on hover */
  detail?: string
  /**
   * Which marks go first when not all fit: higher ones do, such as a Monday
   * over other days @default 0
   */
  priority?: number
  /** The colour token of the mark, such as `warning` or `error` @default 'muted' */
  color?: UiIconColor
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
  /** Scrolls by a number of px, for the user */
  scrollBy: (top: number) => void
}

export interface UiScrollMark extends UiScrollSection {
  /** The distance from the top of the scrollbar, in px */
  top: number
}

/**
 * The marks for the sections, at their place along a scrollbar of `height` px
 * and at least `gap` px apart, so that each can be pressed and room is left to
 * drag the scrollbar. When not all fit, the mark with the id `keep` goes
 * first, then those with a higher priority.
 *
 * A section at the very top of the list gets no mark, and without anything to
 * scroll there are none.
 */
export function placeMarks(
  sections: readonly UiScrollSection[],
  list: Pick<UiScrollMarksList, 'size' | 'offsetOf'>,
  height: number,
  gap: number,
  keep?: string | null,
): UiScrollMark[] {
  if (height <= 0 || list.size <= height) return []
  const rank = (section: UiScrollSection) =>
    section.id === keep ? Infinity : (section.priority ?? 0)
  const candidates = sections
    .filter((section) => section.index > 0)
    .map((section) => ({
      ...section,
      top: (list.offsetOf(section.index) / list.size) * height,
    }))
    .sort((a, b) => compare(rank(b), rank(a)) || a.index - b.index)

  const marks: UiScrollMark[] = []
  for (const mark of candidates) {
    if (marks.every((other) => Math.abs(other.top - mark.top) >= gap)) {
      marks.push(mark)
    }
  }
  return marks.sort((a, b) => a.index - b.index)
}

// Not a difference: that of two infinite ranks is no number
function compare(a: number, b: number): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

/** The section at `scrollTop`, the top of the view */
export function sectionAt(
  sections: readonly UiScrollSection[],
  list: Pick<UiScrollMarksList, 'offsetOf'>,
  scrollTop: number,
): UiScrollSection | undefined {
  // A jump may end a fraction of a pixel before the row
  return sections.findLast(
    (section) => list.offsetOf(section.index) <= scrollTop + 1,
  )
}
