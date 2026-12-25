import type { VDataTable } from 'vuetify/components'

type ReadonlyHeaders = VDataTable['$props']['headers']
type UnwrapReadonlyArrayType<A> = A extends Readonly<Array<infer I>> ? I : never
export type ReadonlyDataTableHeader = UnwrapReadonlyArrayType<ReadonlyHeaders>

/** The header over columns of series that share the start of their name */
export interface TableHeaderGroup {
  id: string
  /** The shared part of the names with the unit: "Turbidity Main Channel [NTU]" */
  label: string
  /** The shared part alone: "Turbidity Main Channel" */
  title: string
}

export interface TableHeaders {
  key: string
  /** What the header shows: within a group only what tells the series apart */
  title: string
  /** The name of the series as configured, with its unit */
  fullName?: string
  group?: TableHeaderGroup
  /** The column is the first after another group, or the first of a group */
  startsGroup?: boolean
  sortable?: boolean
  color?: string
  editable: boolean
}
