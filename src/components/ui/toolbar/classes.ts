export type UiToolbarColor = 'surface-light' | 'surface' | 'transparent'

const colors: Record<UiToolbarColor, string> = {
  'surface-light': 'tw:bg-(--ui-surface-light) tw:text-(--ui-on-surface)',
  surface: 'tw:bg-(--ui-surface) tw:text-(--ui-on-surface)',
  transparent: 'tw:bg-transparent tw:text-inherit',
}

/** The bar: --ui-toolbar-height high, items in a row */
export function toolbarClasses(color: UiToolbarColor, border: boolean): string {
  return [
    'tw:relative tw:box-border tw:flex tw:w-full tw:shrink-0 tw:items-center tw:gap-(--ui-control-gap)',
    'tw:min-h-(--ui-toolbar-height) tw:px-1 tw:text-(length:--ui-font-size)',
    colors[color],
    border
      ? 'tw:border-0 tw:border-b-solid tw:border-b-(length:--ui-border-width) tw:border-b-(--ui-border)'
      : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export const toolbarTitleClasses =
  'tw:m-0 tw:min-w-0 tw:truncate tw:px-2 tw:text-base tw:font-medium tw:leading-normal'

/** UiToolbarItems: a row, or a column, of controls */
export const toolbarItemsClasses = [
  'tw:inline-flex tw:items-center tw:gap-(--ui-control-gap)',
  'tw:data-[orientation=vertical]:flex-col',
  'tw:outline-none',
].join(' ')

/** data-orientation is the direction of the line: across the toolbar */
export const toolbarSeparatorClasses = [
  'tw:shrink-0 tw:border-0 tw:bg-(--ui-border)',
  'tw:data-[orientation=vertical]:mx-1 tw:data-[orientation=vertical]:h-[1.5em] tw:data-[orientation=vertical]:w-(--ui-border-width)',
  'tw:data-[orientation=horizontal]:my-1 tw:data-[orientation=horizontal]:self-stretch tw:data-[orientation=horizontal]:h-(--ui-border-width)',
].join(' ')
