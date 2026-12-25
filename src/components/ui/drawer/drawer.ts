import { cssLength } from '../layout/length'

export interface DrawerWidthOptions {
  open: boolean
  rail: boolean
  /** A rail that expands while hovered or focused is expanded */
  expanded: boolean
  width: number | string
  railWidth: number | string
}

export interface DrawerWidths {
  /** The space the drawer takes in the layout */
  space: string
  /** The width of the panel, which lies over the content while expanded */
  panel: string
}

/** The widths of a drawer that is not temporary */
export function drawerWidths({
  open,
  rail,
  expanded,
  width,
  railWidth,
}: DrawerWidthOptions): DrawerWidths {
  if (!open) return { space: '0px', panel: cssLength(rail ? railWidth : width) }
  if (!rail) return { space: cssLength(width), panel: cssLength(width) }
  return {
    space: cssLength(railWidth),
    panel: cssLength(expanded ? width : railWidth),
  }
}

const panelBase = [
  'tw:box-border tw:flex tw:h-full tw:flex-col tw:overflow-hidden',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
].join(' ')

export const drawerSpaceClasses = [
  'tw:relative tw:h-full tw:shrink-0 tw:overflow-hidden tw:data-expanded:overflow-visible tw:data-[location=end]:order-last',
  'tw:transition-[width] tw:duration-200 tw:motion-reduce:transition-none tw:data-instant:transition-none',
].join(' ')

export const drawerPanelClasses = [
  panelBase,
  'tw:absolute tw:inset-y-0 tw:z-[1] tw:border-0 tw:border-solid tw:border-(--ui-border)',
  'tw:in-data-[location=start]:start-0 tw:in-data-[location=start]:border-e-(length:--ui-border-width)',
  'tw:in-data-[location=end]:end-0 tw:in-data-[location=end]:border-s-(length:--ui-border-width)',
  'tw:transition-[width,visibility,box-shadow] tw:duration-200 tw:motion-reduce:transition-none',
  'tw:in-data-instant:transition-none',
  'tw:in-data-closed:invisible tw:in-data-expanded:shadow-(--ui-shadow)',
].join(' ')

export const drawerBackdropClasses = 'tw:fixed tw:inset-0 tw:bg-(--ui-scrim)'

export const drawerContentClasses = [
  panelBase,
  'tw:outline-none tw:shadow-(--ui-shadow-dialog)',
  'tw:w-[min(var(--ui-drawer-width),calc(100vw-3.5rem))]',
  'tw:pt-[env(safe-area-inset-top)] tw:pb-[env(safe-area-inset-bottom)]',
].join(' ')

export const drawerScrollClasses =
  'tw:min-h-0 tw:flex-1 tw:overflow-x-hidden tw:overflow-y-auto'
