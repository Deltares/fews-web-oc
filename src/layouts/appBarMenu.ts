import type { InjectionKey, ShallowRef } from 'vue'

/** An action of the current view in the menu of the app bar */
export interface AppBarMenuItem {
  id: string
  title: string
  icon: string
  active: boolean
  select: () => void
}

/** Provided by DefaultLayout; the view with the app bar sets the items */
export const appBarMenuItemsKey: InjectionKey<ShallowRef<AppBarMenuItem[]>> =
  Symbol('appBarMenuItems')
