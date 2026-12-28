import { inject, provide, type InjectionKey, type Ref } from 'vue'

/** An option of a UiListbox, as data */
export interface UiListboxOption {
  value: string
  label: string
  subtitle?: string
  icon?: string
  disabled?: boolean
  /** More words typeahead matches */
  keywords?: string[]
}

export interface UiListboxGroup {
  type: 'group'
  label?: string
  items: UiListboxOption[]
}

export interface UiListboxSeparator {
  type: 'separator'
}

export type UiListboxEntry =
  | UiListboxOption
  | UiListboxGroup
  | UiListboxSeparator

/** What is selected: one value, several, or none */
export type UiSelection = string | string[] | null

/**
 * A selection in the shape a single or a `multiple` selection takes: an
 * array, or one value or null
 */
export function selectionValue(
  selection: UiSelection,
  multiple: boolean,
): UiSelection {
  if (multiple) {
    if (Array.isArray(selection)) return selection
    return selection === null ? [] : [selection]
  }
  return Array.isArray(selection) ? (selection[0] ?? null) : selection
}

export function isListboxOption(
  entry: UiListboxEntry,
): entry is UiListboxOption {
  return !('type' in entry)
}

/** The options of a list, without its groups and separators, in order */
export function listboxOptions(
  entries: readonly UiListboxEntry[],
): UiListboxOption[] {
  return entries.flatMap((entry) => {
    if (isListboxOption(entry)) return [entry]
    return entry.type === 'group' ? entry.items : []
  })
}

const multipleKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol(
  'ui-listbox-multiple',
)

export function provideListboxMultiple(multiple: Readonly<Ref<boolean>>) {
  provide(multipleKey, multiple)
}

export function useListboxMultiple(): Readonly<Ref<boolean>> | undefined {
  return inject(multipleKey, undefined)
}
