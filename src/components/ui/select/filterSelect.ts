/** An option of UiFilterSelect */
export interface UiFilterSelectItem<T extends string = string> {
  id: string
  title: string
  value: T
  isPreferred?: boolean
  /** Consecutive items in one group share a select-all; a group of one has none */
  group?: string
}
