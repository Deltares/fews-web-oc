import { inject, provide, type InjectionKey, type Ref } from 'vue'
import { listFocusRingClasses } from '../list/classes'

export interface UiTabItem {
  value: string
  label: string
  icon?: string
  disabled?: boolean
}

export type UiTabsAlign = 'start' | 'center' | 'end' | 'stretch'

interface TabsContext {
  stacked: () => boolean
  align: () => UiTabsAlign
  /** A UiTab adds itself, in mount order; returns its removal */
  register: (tab: RegisteredTab) => () => void
}

export interface RegisteredTab {
  value: () => string
  disabled: () => boolean
}

const tabsKey: InjectionKey<TabsContext> = Symbol('UiTabs')

export function provideTabs(context: TabsContext): void {
  provide(tabsKey, context)
}

export function useTabs(): TabsContext | undefined {
  return inject(tabsKey, undefined)
}

const justify: Record<UiTabsAlign, string> = {
  start: 'tw:justify-start',
  // Tabs that do not fit start at the start, so scrolling reaches all
  center: 'tw:justify-center-safe',
  end: 'tw:justify-end-safe',
  stretch: 'tw:justify-stretch',
}

export function tabsListClasses(align: UiTabsAlign): string {
  return [
    'tw:relative tw:flex tw:min-w-0 tw:shrink-0',
    'tw:data-[orientation=horizontal]:overflow-x-auto tw:data-[orientation=vertical]:flex-col',
    justify[align],
  ].join(' ')
}

export function tabClasses(stacked: boolean, stretch: boolean): string {
  return [
    'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:gap-(--ui-control-gap)',
    'tw:m-0 tw:min-h-(--ui-item-height) tw:px-(--ui-control-px) tw:border-0 tw:bg-transparent',
    'tw:text-(length:--ui-font-size) tw:font-medium tw:leading-none tw:whitespace-nowrap tw:[text-transform:var(--ui-button-transform)]',
    'tw:text-(--ui-muted) tw:cursor-pointer tw:select-none tw:transition-colors',
    'tw:hover:not-data-disabled:bg-(--ui-hover) tw:data-selected:text-(--ui-on-surface)',
    'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
    'tw:data-[orientation=vertical]:justify-start',
    listFocusRingClasses,
    stacked ? 'tw:flex-col tw:gap-1 tw:py-1' : '',
    stretch ? 'tw:flex-1' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

/** The line under the selected tab, or beside it in a vertical list */
export const tabsIndicatorClasses = [
  'tw:pointer-events-none tw:absolute tw:bg-(--ui-primary) tw:not-data-visible:hidden',
  'tw:transition-[left,top,width,height] tw:duration-200 tw:motion-reduce:transition-none tw:data-[activation-direction=none]:transition-none',
  'tw:data-[orientation=horizontal]:bottom-0 tw:data-[orientation=horizontal]:h-0.5 tw:data-[orientation=horizontal]:left-(--active-tab-left) tw:data-[orientation=horizontal]:w-(--active-tab-width)',
  'tw:data-[orientation=vertical]:end-0 tw:data-[orientation=vertical]:w-0.5 tw:data-[orientation=vertical]:top-(--active-tab-top) tw:data-[orientation=vertical]:h-(--active-tab-height)',
].join(' ')

export const tabPanelClasses = `tw:min-h-0 tw:min-w-0 tw:outline-none ${listFocusRingClasses}`

interface WindowContext {
  value: Ref<string | null>
  keepMounted: () => boolean
}

const windowKey: InjectionKey<WindowContext> = Symbol('UiWindow')

export function provideWindow(context: WindowContext): void {
  provide(windowKey, context)
}

export function useWindow(): WindowContext | undefined {
  return inject(windowKey, undefined)
}
