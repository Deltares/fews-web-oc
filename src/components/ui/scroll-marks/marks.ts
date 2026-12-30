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
   * A CSS colour that is not of the theme, such as that of a level in the
   * configuration, in place of `color`. It is drawn as it is, with an edge,
   * so that a light one shows on a light surface and a dark one on a dark.
   */
  ownColor?: string
  /**
   * Longer than the other marks, also while it is not pointed at, and for a
   * section thicker too: for one to look at, so that not only its colour tells
   */
  strong?: boolean
  /**
   * For a strong mark: as long as the margin allows, for the worst of them,
   * so that two kinds of strong marks differ in more than colour
   */
  long?: boolean
  /**
   * Set for a mark of a place within a section, such as a message to look at,
   * rather than the start of one. Its line is thin, also when it is strong.
   * The previous and next buttons and the name of the section on touch skip it.
   */
  place?: {
    /** How many rows it covers, from `index` */
    rows: number
    /**
     * When not all marks fit but all of these do, they go before the sections,
     * else after them; other places go last. Of places that do not all fit,
     * those at the start of the list are taken.
     */
    first?: boolean
  }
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
 * At most `max` of the sections and places, in the order of the list. The one
 * with the id `keep` is always among them. When not all fit: the places that
 * go first if there is room for all of them; then the sections with a higher
 * priority, and of a priority that does not fit as a whole an even spread;
 * then places from the start of the list, those that go first before others.
 */
export function pickMarks(
  sections: readonly UiScrollSection[],
  max: number,
  keep?: string | null,
): UiScrollSection[] {
  if (sections.length <= max) return [...sections]
  const kept = sections.filter(({ id }) => id === keep)
  const marks = new Set(kept.slice(0, Math.max(max, 0)))
  const room = () => Math.max(max - marks.size, 0)
  const isNew = (section: UiScrollSection) => !marks.has(section)
  const takeFromStart = (candidates: UiScrollSection[]) => {
    for (const section of candidates.filter(isNew).slice(0, room())) {
      marks.add(section)
    }
  }

  const first = sections.filter(({ place }) => place?.first)
  if (first.filter(isNew).length <= room()) takeFromStart(first)

  const starts = sections.filter((s) => !s.place && isNew(s))
  const priorities = new Set(starts.map(({ priority }) => priority ?? 0))
  for (const priority of [...priorities].sort((a, b) => b - a)) {
    const group = starts.filter((s) => (s.priority ?? 0) === priority)
    const count = Math.min(group.length, room())
    for (let i = 0; i < count; i++) {
      marks.add(group[Math.floor((i * group.length) / count)])
    }
  }

  // Those that did not all fit fill the room, so then no others follow
  takeFromStart(first)
  takeFromStart(sections.filter((s) => s.place && !s.place.first))
  return sections.filter((section) => marks.has(section))
}

/**
 * The ids of the marks of which a part is in view: that of a section up to the
 * next section, that of a place as far as its rows go
 */
export function marksInView(
  marks: readonly UiScrollSection[],
  list: Pick<UiScrollMarksList, 'size' | 'offsetOf'>,
  scrollTop: number,
  height: number,
): Set<string> {
  const ids: string[] = []
  // From the last on, so that each section knows where the next one starts
  let end = list.size
  for (let position = marks.length - 1; position >= 0; position--) {
    const mark = marks[position]
    const start = list.offsetOf(mark.index)
    const stop = mark.place ? endOfPlace(mark, list) : end
    if (start < scrollTop + height && stop > scrollTop + 1) ids.push(mark.id)
    if (!mark.place) end = start
  }
  return new Set(ids.toReversed())
}

// A list gives 0 for the row after its last
function endOfPlace(
  { index, place }: UiScrollSection,
  list: Pick<UiScrollMarksList, 'size' | 'offsetOf'>,
): number {
  return list.offsetOf(index + (place?.rows ?? 1)) || list.size
}

/**
 * The mark at `scrollTop`, the top of the view: a place while its rows are
 * there, else the section
 */
export function markAt(
  marks: readonly UiScrollSection[],
  list: Pick<UiScrollMarksList, 'size' | 'offsetOf'>,
  scrollTop: number,
): UiScrollSection | undefined {
  return marks.findLast(
    (mark) =>
      list.offsetOf(mark.index) <= scrollTop + 1 &&
      (!mark.place || endOfPlace(mark, list) > scrollTop + 1),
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
