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
  UiListboxOption | UiListboxGroup | UiListboxSeparator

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
