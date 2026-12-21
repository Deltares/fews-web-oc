export interface UiSegmentedItem<V extends string = string> {
  value: V
  label: string
  /** Shows this icon instead of the label, which becomes its name and tooltip */
  icon?: string
  /** E.g. a rotation, for a glyph that MDI only has in another direction */
  iconClass?: string
  count?: number
  disabled?: boolean
}
