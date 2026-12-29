import type { InjectionKey, ShallowRef } from 'vue'

import type { SidePanelStatus } from '@/services/useSidePanelStatus'

/** An action of the current view in the menu of the app bar */
export interface AppBarMenuItem {
  id: string
  title: string
  icon: string
  active: boolean
  status?: SidePanelStatus
  select: () => void
}

/** Provided by DefaultLayout; the view with the app bar sets the items */
export const appBarMenuItemsKey: InjectionKey<ShallowRef<AppBarMenuItem[]>> =
  Symbol('appBarMenuItems')
