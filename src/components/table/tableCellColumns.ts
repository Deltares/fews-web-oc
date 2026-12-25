import type { ComputedRef, InjectionKey, Ref } from 'vue'
import type { TableCells } from '@/lib/table/seriesCells'

/** What a cell needs to know of its column */
export interface TableCellColumn {
  /** The decimals of the column: values with fewer get zeros */
  decimals: number
  /** The column is the first of a group, or the first after one */
  startsGroup: boolean
  /**
   * The room for the longest value of the column and its marks, as a CSS
   * width: the marks of a flag stand at its left, next to the numbers
   */
  width?: string
}

/**
 * The table gives its cells their columns by series id. Not as props: a cell
 * is made or checked for every row that scrolls into view, and each prop
 * adds to that.
 */
export const tableCellColumnsKey: InjectionKey<
  ComputedRef<ReadonlyMap<string, TableCellColumn>>
> = Symbol('tableCellColumns')

/** What a cell needs to know of its place in its series and in the view */
export interface TableCellPlaces {
  /** Made by the table once for each update of its rows */
  cells: Readonly<Ref<TableCells>>
  /** The latest row is the first one shown */
  descending: Readonly<Ref<boolean>>
  /** The row at the top of the view, counted in date order */
  firstRowInView: Readonly<Ref<number>>
}

export const tableCellPlacesKey: InjectionKey<TableCellPlaces> =
  Symbol('tableCellPlaces')
