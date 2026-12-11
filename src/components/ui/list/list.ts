import {
  computed,
  inject,
  provide,
  type ComputedRef,
  type InjectionKey,
} from 'vue'

const levelKey: InjectionKey<ComputedRef<number>> = Symbol('ui-list-level')
const itemTagKey: InjectionKey<string> = Symbol('ui-list-item-tag')

/** The element of UiListItems: `li`, or `div` in rows that are list items themselves */
export function useListItemTag(): string {
  return inject(itemTagKey, 'li')
}

export function provideListItemTag(tag: string) {
  provide(itemTagKey, tag)
}

/** How deep a list sits in UiListGroups: 0 at the top */
export function useListLevel(): ComputedRef<number> {
  return inject(
    levelKey,
    computed(() => 0),
  )
}

/** Lists inside a group are one level deeper */
export function provideListLevel(level: ComputedRef<number>) {
  provide(levelKey, level)
}
