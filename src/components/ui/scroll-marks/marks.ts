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
  /**
   * For a strong mark: as long as the margin allows, for the worst of them,
   * so that two kinds of strong marks differ in more than colour
   */
  long?: boolean
  /**
   * Set for a mark of a place within a section, such as a message to look at,
   * rather than the start of one. The previous and next buttons and the name
   * of the section on touch skip it.
   */
  place?: {
    /** How many rows it covers, from `index` */
    rows: number
    /**
     * When not all marks fit, these go before the sections, all of them or
     * none; other places go after the sections, from the start of the list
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
 * with the id `keep` is always among them. Places that go first come next, all
 * of them or, without room for all, none of any place. Then the sections with
 * a higher priority; of a priority that does not fit as a whole, an even
 * spread is taken. Room that is left goes to the other places.
 *
 * Set `leftOut` when the places that go first were left out before: they come
 * back only with room for one more, so that the choice does not go back and
 * forth while a list at the limit gets new rows and drops old ones.
 */
export function pickMarks(
  sections: readonly UiScrollSection[],
  max: number,
  keep?: string | null,
  leftOut = false,
): UiScrollSection[] {
  const first = sections.filter(({ place }) => place?.first)
  const spare = leftOut && first.length > 0 ? 1 : 0
  if (sections.length <= max && spare === 0) return [...sections]
  const kept = sections.filter(({ id }) => id === keep)
  const marks = new Set(kept.slice(0, Math.max(max, 0)))
  const room = () => Math.max(max - marks.size, 0)
  const isNew = (section: UiScrollSection) => !marks.has(section)
  const firstFit = first.filter(isNew).length + spare <= room()
  if (firstFit) for (const section of first) marks.add(section)

  const starts = sections.filter((s) => !s.place && isNew(s))
  const priorities = new Set(starts.map(({ priority }) => priority ?? 0))
  for (const priority of [...priorities].sort((a, b) => b - a)) {
    const group = starts.filter((s) => (s.priority ?? 0) === priority)
    const count = Math.min(group.length, room())
    for (let i = 0; i < count; i++) {
      marks.add(group[Math.floor((i * group.length) / count)])
    }
  }

  if (firstFit) {
    const rest = sections.filter((s) => s.place && !s.place.first && isNew(s))
    for (const section of rest.slice(0, room())) marks.add(section)
  }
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
