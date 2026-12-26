import type { ProblemKind } from '@/lib/table/problems'

// The texts of the kinds of problems, by their full key: a search for a key
// finds where it is used, and the test of the translations does too.

/** The kinds in the menu: "Gaps" */
export const kindMenuTexts: Record<ProblemKind, string> = {
  unsaved: 'timeSeriesTable.toCheck.kind.unsaved',
  gap: 'timeSeriesTable.toCheck.kind.gap',
  unreliable: 'timeSeriesTable.toCheck.kind.unreliable',
  doubtful: 'timeSeriesTable.toCheck.kind.doubtful',
  comment: 'timeSeriesTable.toCheck.kind.comment',
}

/** One problem, where a step stops: "Gap" */
export const kindStopTexts: Record<ProblemKind, string> = {
  unsaved: 'timeSeriesTable.toCheck.one.unsaved',
  gap: 'timeSeriesTable.toCheck.one.gap',
  unreliable: 'timeSeriesTable.toCheck.one.unreliable',
  doubtful: 'timeSeriesTable.toCheck.one.doubtful',
  comment: 'timeSeriesTable.toCheck.one.comment',
}

/** How many a day has: "2 gaps" */
export const kindCountTexts: Record<ProblemKind, string> = {
  unsaved: 'timeSeriesTable.sections.count.unsaved',
  gap: 'timeSeriesTable.sections.count.gap',
  unreliable: 'timeSeriesTable.sections.count.unreliable',
  doubtful: 'timeSeriesTable.sections.count.doubtful',
  comment: 'timeSeriesTable.sections.count.comment',
}

/** A problem that goes on from a day before: "unreliable" */
export const kindRunTexts: Record<ProblemKind, string> = {
  unsaved: 'timeSeriesTable.sections.kind.unsaved',
  gap: 'timeSeriesTable.sections.kind.gap',
  unreliable: 'timeSeriesTable.sections.kind.unreliable',
  doubtful: 'timeSeriesTable.sections.kind.doubtful',
  comment: 'timeSeriesTable.sections.kind.comment',
}
