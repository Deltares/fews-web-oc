export interface UiSegmentedItem<V extends string = string> {
  value: V
  label: string
  count?: number
  disabled?: boolean
}
