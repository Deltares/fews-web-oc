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
}
