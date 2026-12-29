export interface RunPattern {
  /** Undefined for a solid line */
  dash?: string
  /** The least width of its line, in pixels */
  minWidth: number
  /** The most, for the runs that share one thin pattern */
  maxWidth?: number
}

/** Not those of FEWS: "5 5", "5 5 1 5" and round dots */
const PATTERNS: RunPattern[] = [
  { minWidth: 2 },
  { dash: '9 4', minWidth: 1.5 },
  { dash: '4 3', minWidth: 1.5 },
  { dash: '9 3 2 3', minWidth: 1.5 },
]
/** More patterns cannot be told apart; the number at the line does that */
const OTHERS: RunPattern = { dash: '1.5 3', minWidth: 1, maxWidth: 1 }

/** The line of a run by its number, the same in each chart and in the panels */
export const getRunPattern = (number: number): RunPattern =>
  PATTERNS[number - 1] ?? OTHERS
