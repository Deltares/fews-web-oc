import type { InjectionKey, Ref, Slots } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { listRowClasses } from '../list/classes'

/** An item of a UiTree, as data */
export interface UiTreeItem {
  /** Unique in the tree */
  value: string
  label: string
  icon?: string
  /** Leave out for a leaf; an empty list is a branch whose children load */
  children?: UiTreeItem[]
  disabled?: boolean
  /** A router location: the item is a link */
  to?: RouteLocationRaw
  /** A plain link, outside the router */
  href?: string
}

export interface UiTreeContext {
  slots: Slots
  checkable: Readonly<Ref<boolean>>
  hrefOf: (item: UiTreeItem) => string | undefined
}

export const treeContextKey: InjectionKey<UiTreeContext> = Symbol('ui-tree')

export const treeClasses = 'tw:relative tw:flex tw:flex-col tw:outline-none'

/** The item holds the focus and its group; the label inside is the row */
export const treeItemClasses = 'tw:block tw:outline-none'

export const treeLabelClasses = [
  listRowClasses,
  'tw:cursor-pointer',
  'tw:hover:not-data-disabled:bg-(--ui-hover)',
  'tw:data-selected:bg-(--ui-active) tw:data-selected:text-(--ui-active-text)',
  'tw:data-current:font-medium tw:data-current:text-(--ui-active-text)',
  'tw:data-disabled:cursor-not-allowed',
  // Focus is on the item: draw its ring on the row
  'tw:[:focus-visible>&]:outline-solid tw:[:focus-visible>&]:outline-(length:--ui-ring-width) tw:[:focus-visible>&]:outline-(--ui-ring)',
  'tw:[:focus-visible>&]:outline-offset-[calc(var(--ui-ring-width)*-1)]',
].join(' ')

export const treeIndicatorClasses =
  'tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:transition-transform tw:duration-150 tw:motion-reduce:transition-none tw:data-expanded:rotate-90'

export const treeGroupClasses = 'tw:flex tw:flex-col'

/** Each item with all of its descendants, depth first */
export function* walkTree(items: readonly UiTreeItem[]): Generator<UiTreeItem> {
  for (const item of items) {
    yield item
    if (item.children) yield* walkTree(item.children)
  }
}

export function findTreeItem(
  items: readonly UiTreeItem[],
  value: string,
): UiTreeItem | undefined {
  for (const item of walkTree(items)) {
    if (item.value === value) return item
  }
  return undefined
}

/** The values of the branches above an item, from the top down */
export function treeAncestors(
  items: readonly UiTreeItem[],
  value: string,
): string[] | undefined {
  for (const item of items) {
    if (item.value === value) return []
    if (item.children) {
      const path = treeAncestors(item.children, value)
      if (path) return [item.value, ...path]
    }
  }
  return undefined
}

/** Whether a click should be left to the browser: a new tab or window */
export function opensElsewhere(event: Event | undefined): boolean {
  if (!(event instanceof MouseEvent)) return false
  return (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
}
