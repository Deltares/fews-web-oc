import type { UiVisibleRows } from '../virtual/useVirtualizer'

/** A point worth scrolling to in a list, such as a letter or a day */
export interface UiScrollSection {
  /** The index in the list of the first row of the section */
  index: number
  label: string
  /** What the strip shows when `label` is too wide for it; part of `label` */
  shortLabel?: string
}

/** The position in `sections`, sorted by index, of the section `row` is in */
export function sectionAt(
  sections: readonly UiScrollSection[],
  row: number,
): number {
  return sections.findLastIndex((section) => section.index <= row)
}

/**
 * The section to mark as current: the one the first row in view belongs to.
 * The last sections of a list may not reach the top of the view: when the list
 * is at its end, the section last jumped to is current while it is in view.
 */
export function currentSection(
  sections: readonly UiScrollSection[],
  visible: UiVisibleRows | undefined,
  jumped: number | null,
): number {
  if (!visible) return -1
  if (visible.atEnd && jumped !== null) {
    const row = sections[jumped]?.index
    if (row !== undefined && row >= visible.first && row <= visible.last) {
      return jumped
    }
  }
  return sectionAt(sections, visible.first)
}

/**
 * The positions of the sections to show when only `slots` of the `count` fit.
 * Each slot stands for an equal share of the sections and shows its first, or
 * the current section when that is in its share.
 */
export function sampleSections(
  count: number,
  slots: number,
  current: number,
): number[] {
  const shown = Math.min(count, Math.max(1, slots))
  return Array.from({ length: shown }, (_, slot) => {
    const start = Math.floor((slot * count) / shown)
    const end = Math.floor(((slot + 1) * count) / shown)
    return current >= start && current < end ? current : start
  })
}
