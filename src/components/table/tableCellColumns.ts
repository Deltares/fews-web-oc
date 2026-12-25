import type { ComputedRef, InjectionKey } from 'vue'

/** What a cell needs to know of its column */
export interface TableCellColumn {
  /** The decimals of the column: values with fewer get zeros */
  decimals: number
  /** The column is the first of a group, or the first after one */
  startsGroup: boolean
}

/**
 * The table gives its cells their columns by series id. Not as props: a cell
 * is made or checked for every row that scrolls into view, and each prop
 * adds to that.
 */
export const tableCellColumnsKey: InjectionKey<
  ComputedRef<ReadonlyMap<string, TableCellColumn>>
> = Symbol('tableCellColumns')
