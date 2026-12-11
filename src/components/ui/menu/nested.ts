import type { RouteLocationRaw } from 'vue-router'

/**
 * An entry of a nested menu: an action, a link (`href`, or a router `to`), or
 * a submenu (`children`). The same shape as `ColumnItem` of HierarchicalMenu,
 * so its trees can be shown as a menu.
 */
export interface UiMenuNode {
  id: string
  name: string
  children?: UiMenuNode[]
  to?: RouteLocationRaw
  href?: string
  target?: string
  icon?: string
  appendIcon?: string
  disabled?: boolean
}

/** The node with `id` anywhere in the tree */
export function findMenuNode(
  items: readonly UiMenuNode[],
  id: string,
): UiMenuNode | undefined {
  for (const item of items) {
    if (item.id === id) return item
    const found = item.children && findMenuNode(item.children, id)
    if (found) return found
  }
  return undefined
}
