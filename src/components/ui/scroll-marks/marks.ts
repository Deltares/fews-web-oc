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
  /**
   * Longer and thicker than the other marks, also while it is not pointed
   * at: for a section to look at, so that not only its colour tells
   */
  strong?: boolean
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

/**
 * At most `max` of the sections, in their order. The one with the id `keep`
 * goes first, then those with a higher priority; of a priority that does not
 * fit as a whole, an even spread is taken.
 */
export function pickMarks(
  sections: readonly UiScrollSection[],
  max: number,
  keep?: string | null,
): UiScrollSection[] {
  if (sections.length <= max) return [...sections]
  const rank = (section: UiScrollSection) =>
    section.id === keep ? Infinity : (section.priority ?? 0)
  const marks: UiScrollSection[] = []
  for (const key of [...new Set(sections.map(rank))].sort(descending)) {
    const group = sections.filter((section) => rank(section) === key)
    const count = Math.min(group.length, max - marks.length)
    for (let i = 0; i < count; i++) {
      marks.push(group[Math.floor((i * group.length) / count)])
    }
  }
  return marks.sort((a, b) => a.index - b.index)
}

// Not a difference: that of two infinite ranks is no number
function descending(a: number, b: number): number {
  if (a === b) return 0
  return a < b ? 1 : -1
}

/** The ids of the marks of which a part is in view, up to the next mark */
export function marksInView(
  marks: readonly UiScrollSection[],
  list: Pick<UiScrollMarksList, 'size' | 'offsetOf'>,
  scrollTop: number,
  height: number,
): Set<string> {
  const startOf = (position: number) =>
    position < marks.length ? list.offsetOf(marks[position].index) : list.size
  return new Set(
    marks
      .filter(
        (_, position) =>
          startOf(position) < scrollTop + height &&
          startOf(position + 1) > scrollTop + 1,
      )
      .map(({ id }) => id),
  )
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

/** The nearest section that starts above the top of the view */
export function sectionBefore(
  sections: readonly UiScrollSection[],
  list: Pick<UiScrollMarksList, 'offsetOf'>,
  scrollTop: number,
): UiScrollSection | undefined {
  return sections.findLast(
    (section) => list.offsetOf(section.index) < scrollTop - 1,
  )
}

/** The nearest section that starts below the top of the view */
export function sectionAfter(
  sections: readonly UiScrollSection[],
  list: Pick<UiScrollMarksList, 'offsetOf'>,
  scrollTop: number,
): UiScrollSection | undefined {
  return sections.find(
    (section) => list.offsetOf(section.index) > scrollTop + 1,
  )
}
