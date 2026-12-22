import type { InjectionKey, ShallowRef } from 'vue'

/** What an open side panel asks of the layout */
export interface OpenSidePanelSpace {
  /** In px, until the user resizes the panel */
  defaultWidth: number
}

/** The open side panel, so the layout knows when to make room for it */
export const openSidePanelKey: InjectionKey<
  ShallowRef<OpenSidePanelSpace | null>
> = Symbol('openSidePanel')
