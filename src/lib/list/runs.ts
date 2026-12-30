/** Rows next to each other that belong together */
export interface RowRun<T, K> {
  key: K
  /** The index in the list of the first row */
  index: number
  rows: T[]
}

/** The runs of rows with the same key, in the order of the list */
export function runsOf<T, K>(
  rows: readonly T[],
  keyOf: (row: T) => K,
): RowRun<T, K>[] {
  const runs: RowRun<T, K>[] = []
  rows.forEach((row, index) => {
    const key = keyOf(row)
    const run = runs.at(-1)
    if (run?.key === key) run.rows.push(row)
    else runs.push({ key, index, rows: [row] })
  })
  return runs
}
