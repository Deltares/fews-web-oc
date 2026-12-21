import { focusRingClasses } from '../button/variants'

/*
 * Class strings for list rows, shared by UiListItem, UiListGroup, UiListbox
 * and UiTree. Heights and padding come from the density tokens, corners from
 * the shape. `--ui-list-indent` indents rows in nested groups.
 */
export const listClasses = 'tw:m-0 tw:flex tw:flex-col tw:p-0 tw:list-none'

const rowRadius = 'tw:rounded-[max(0px,calc(var(--ui-radius-container)-2px))]'

export const listRowClasses = [
  'tw:relative tw:box-border tw:flex tw:w-full tw:items-center tw:gap-(--ui-control-gap)',
  'tw:min-h-(--ui-item-height) tw:py-(--ui-item-py) tw:pe-(--ui-control-px)',
  'tw:ps-[calc(var(--ui-control-px)+var(--ui-list-indent,0px))]',
  rowRadius,
  'tw:text-start tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface) tw:no-underline',
  'tw:select-none tw:data-disabled:opacity-50',
].join(' ')

// The ring sits inside the row, so neighbours and scrollers don't clip it
const insetRing = `${focusRingClasses()} tw:focus-visible:outline-offset-[calc(var(--ui-ring-width)*-1)]`

/** Rows that can be pressed: hover, active and keyboard focus */
export const listActionClasses = [
  'tw:cursor-pointer tw:border-0 tw:bg-transparent tw:font-[inherit] tw:outline-none',
  'tw:hover:not-data-disabled:bg-(--ui-hover)',
  'tw:data-active:bg-(--ui-active) tw:data-active:text-(--ui-active-text)',
  'tw:data-disabled:cursor-not-allowed',
  insetRing,
].join(' ')

/** Options of a listbox: highlighted by the keyboard or pointer */
export const listOptionClasses = [
  'tw:cursor-pointer tw:outline-none',
  'tw:data-highlighted:bg-(--ui-hover)',
  'tw:data-selected:bg-(--ui-active) tw:data-selected:text-(--ui-active-text)',
  'tw:data-disabled:cursor-not-allowed',
  insetRing,
].join(' ')

export const listTextClasses =
  'tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:justify-center'

export const listTitleClasses = 'tw:truncate'

export const listSubtitleClasses =
  'tw:truncate tw:text-[0.875em] tw:text-(--ui-muted)'

export const listSubheaderClasses = [
  'tw:flex tw:items-center tw:min-h-(--ui-item-height) tw:px-(--ui-control-px)',
  'tw:text-[0.875em] tw:font-medium tw:text-(--ui-muted)',
].join(' ')

export const listSeparatorClasses =
  'tw:my-1 tw:h-0 tw:border-0 tw:border-t-solid tw:border-t-(length:--ui-border-width) tw:border-t-(--ui-border)'

/** The width an indent level takes: an icon and the gap after it */
export const listIndentStep =
  'calc(var(--ui-icon-size) + var(--ui-control-gap))'

export function listIndent(level: number): string {
  return level > 0 ? `calc(${level} * ${listIndentStep})` : '0px'
}

export { insetRing as listFocusRingClasses, rowRadius as listRowRadius }
