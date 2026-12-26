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
