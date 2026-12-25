/** A short line under the name of a column, about all of its series */
export interface TableHeaderNote {
  id: 'from' | 'to' | 'empty' | 'flag'
  /** Comes before the text and is the first to give way: "from", "to" */
  word?: string
  /**
   * Stands in for the word where the column has no room for it: "≥" for
   * from, "≤" for to. Drawn, not text: what is read and copied is the word.
   */
  sign?: string
  /** Always shown in full: the time, or all of a note without one */
  text: string
  /** The note in full, as its tooltip */
  full: string
}
