import type { CellData, RowData, TableFeatures } from '@tanstack/vue-table'

export interface UiTableColumnMeta {
  numeric?: boolean
  accent?: string
}

declare module '@tanstack/vue-table' {
  interface ColumnMeta<
    TFeatures extends TableFeatures,
    TData extends RowData,
    TValue extends CellData = CellData,
  > {
    ui?: UiTableColumnMeta
  }
}

export interface UiTableHandle {
  scrollElement: HTMLDivElement | null
  rowHeight: number
  scrollToIndex: (
    index: number,
    align?: 'auto' | 'center' | 'end' | 'start',
  ) => void
  /** Measures the height of the rows again, after all of them changed */
  remeasure: () => void
  /**
   * Moves the focus to the cell of a column in a row and scrolls it into
   * view; with `control` to the first field or button in it
   */
  focusCell: (
    index: number,
    columnId: string,
    options?: { align?: 'auto' | 'center'; control?: boolean },
  ) => void
  /**
   * The height of all rows together, in px; 0 for a table that is not
   * virtualized and has no slot `marks`
   */
  totalHeight: number
  /** Where a row starts, in px from the first row; 0 when `totalHeight` is */
  offsetOf: (index: number) => number
  /** Scrolls by a number of px, for the user */
  scrollBy: (top: number) => void
}
