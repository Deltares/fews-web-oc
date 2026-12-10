// ui-sdk ToggleGroup always holds a list; a single choice is one value or null.
export type ToggleValue = string | string[] | null
export type ToggleModel = ToggleValue | undefined

export function toToggleValue(model: ToggleModel): string[] {
  if (model === null || model === undefined) return []
  return Array.isArray(model) ? [...model] : [model]
}

export function fromToggleValue(
  value: string[],
  multiple: boolean,
): ToggleValue {
  return multiple ? [...value] : (value[0] ?? null)
}
