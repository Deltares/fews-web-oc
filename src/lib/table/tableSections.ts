import { DateTime } from 'luxon'
import {
  getProblemRow,
  problemKinds,
  type ProblemKind,
  type TableProblem,
} from './problems'

// The rows of a table in sections of a day, for the marks along the rows:
// where each day starts and which problems it has. Rows are those in date
// order, earliest first.

export type SectionUnit = 'day' | 'month' | 'year'

/** A problem that started in a section the table shows earlier */
export interface SectionRunOn {
  kind: ProblemKind
  /** The time of its last cell as the table shows it */
  until: number
}

export interface TableSection {
  /** `2026-12-25`, `2026-12` or `2026`, in the time zone */
  key: string
  unit: SectionUnit
  /** The time of the first row of it */
  time: number
  /** The first and last row of it, both included */
  first: number
  last: number
  /** The problems that start in it as the table shows them, for each kind */
  counts: Partial<Record<ProblemKind, number>>
  /** The problems that started before it and go on in it */
  runsOn: SectionRunOn[]
}

/** More sections than this of a unit, and the next unit is taken */
export const maxSections = 62

const keyFormat: Record<SectionUnit, string> = {
  day: 'yyyy-MM-dd',
  month: 'yyyy-MM',
  year: 'yyyy',
}

/**
 * The rows by day, month or year in a time zone. The end of a section is
 * asked once for each section, not for each row. A day of 23 or 25 hours,
 * when the clock changes, is one day.
 */
function splitRows(
  times: readonly number[],
  unit: SectionUnit,
  zone: string | undefined,
): TableSection[] {
  const sections: TableSection[] = []
  let end = -Infinity
  times.forEach((time, row) => {
    const current = sections.at(-1)
    if (current && time < end) {
      current.last = row
      return
    }
    const date = DateTime.fromMillis(time, { zone })
    end = date
      .startOf(unit)
      .plus({ [unit]: 1 })
      .toMillis()
    sections.push({
      key: date.toFormat(keyFormat[unit]),
      unit,
      time,
      first: row,
      last: row,
      counts: {},
      runsOn: [],
    })
  })
  return sections
}

/** The section a row is in */
function findSection(sections: readonly TableSection[], row: number) {
  let low = 0
  let high = sections.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (sections[middle].first <= row) low = middle
    else high = middle - 1
  }
  return low
}

function addProblem(
  sections: readonly TableSection[],
  problem: TableProblem,
  descending: boolean,
) {
  const shownFirst = findSection(sections, getProblemRow(problem, descending))
  const section = sections[shownFirst]
  section.counts[problem.kind] = (section.counts[problem.kind] ?? 0) + 1

  // The sections it goes on in, further down the table
  const shownLast = findSection(
    sections,
    descending ? problem.start : problem.end,
  )
  const until = descending ? problem.from : problem.to
  const first = Math.min(shownFirst, shownLast)
  const last = Math.max(shownFirst, shownLast)
  for (let index = first; index <= last; index++) {
    if (index === shownFirst) continue
    sections[index].runsOn.push({ kind: problem.kind, until })
  }
}

/**
 * The sections of the rows at `times`, earliest first: days, or months when
 * there are more than {@link maxSections} days, or years. A problem counts
 * for the section of its first cell as the table shows it; the sections it
 * goes on in name it in `runsOn`. A series that is flagged as a whole is said
 * in its header and marks no section.
 */
export function createTableSections(
  times: readonly number[],
  problems: readonly TableProblem[],
  options: { zone?: string; descending?: boolean } = {},
): TableSection[] {
  const { zone, descending = false } = options
  let sections = splitRows(times, 'day', zone)
  if (sections.length > maxSections) sections = splitRows(times, 'month', zone)
  if (sections.length > maxSections) sections = splitRows(times, 'year', zone)
  if (sections.length === 0) return sections
  for (const problem of problems) {
    if (!problem.whole) addProblem(sections, problem, descending)
  }
  return sections
}

/** The kinds a section has problems of, in the order of {@link problemKinds} */
export function getSectionKinds(section: TableSection): ProblemKind[] {
  return problemKinds.filter((kind) => (section.counts[kind] ?? 0) > 0)
}

/**
 * Which sections keep their mark when not all marks fit: one with a change
 * that is not saved before one with another problem, then the first day of
 * a month, then a Monday.
 */
export const sectionPriority = {
  unsaved: 4,
  problem: 3,
  month: 2,
  week: 1,
  other: 0,
} as const

export function getSectionPriority(section: TableSection): number {
  if (section.counts.unsaved) return sectionPriority.unsaved
  if (getSectionKinds(section).length > 0) return sectionPriority.problem
  if (section.unit !== 'day') return sectionPriority.other
  const { day, weekday } = DateTime.fromISO(section.key)
  if (day === 1) return sectionPriority.month
  return weekday === 1 ? sectionPriority.week : sectionPriority.other
}

/** Runs of one kind that go on in a section, counted together */
export interface SectionRunGroup {
  kind: ProblemKind
  count: number
  /** Where the one that goes on furthest ends, as the table shows it */
  until: number
}

/**
 * What goes on in a section, for each kind once: with forty series in a run
 * a text for each is no text to read. `until` is the time of the run that
 * goes on furthest: the latest end, or the earliest start when the latest
 * row is on top.
 */
export function groupRunsOn(
  runsOn: readonly SectionRunOn[],
  descending: boolean,
): SectionRunGroup[] {
  const groups = new Map<ProblemKind, SectionRunGroup>()
  for (const { kind, until } of runsOn) {
    const group = groups.get(kind)
    if (!group) {
      groups.set(kind, { kind, count: 1, until })
      continue
    }
    group.count++
    group.until = descending
      ? Math.min(group.until, until)
      : Math.max(group.until, until)
  }
  return problemKinds.flatMap((kind) => groups.get(kind) ?? [])
}
