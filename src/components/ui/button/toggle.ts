/**
 * v-model of UiToggleGroup and UiChipGroup: one value (or null) for a single
 * choice, a list with `multiple`. ui-sdk.dev ToggleGroup always works with a
 * list.
 */
export type ToggleModel = string | string[] | null | undefined

export function toToggleValue(model: ToggleModel): string[] {
  if (model === null || model === undefined) return []
  return Array.isArray(model) ? [...model] : [model]
}

export function fromToggleValue(
  value: string[],
  multiple: boolean,
): string | string[] | null {
  return multiple ? [...value] : (value[0] ?? null)
}
