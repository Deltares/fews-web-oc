import type { UiSelection } from '../list/listbox'
import { listFocusRingClasses } from '../list/classes'

/** The open panels of a v-model as the array the accordion wants */
export function openPanels(selection: UiSelection): string[] {
  if (Array.isArray(selection)) return selection
  return selection === null ? [] : [selection]
}

export const expansionPanelsClasses = [
  'tw:m-0 tw:flex tw:flex-col tw:overflow-hidden tw:bg-(--ui-surface)',
  'tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border) tw:rounded-(--ui-radius-container)',
].join(' ')

export const expansionPanelClasses =
  'tw:not-first:border-0 tw:not-first:border-t-solid tw:not-first:border-t-(length:--ui-border-width) tw:not-first:border-t-(--ui-border)'

export const expansionHeaderClasses =
  'tw:m-0 tw:text-[length:inherit] tw:font-[inherit]'

export const expansionTriggerClasses = [
  'tw:group tw:relative tw:box-border tw:flex tw:w-full tw:items-center tw:gap-(--ui-control-gap)',
  'tw:min-h-(--ui-item-height) tw:py-2 tw:px-(--ui-control-px) tw:m-0 tw:border-0 tw:bg-transparent',
  'tw:text-start tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-on-surface) tw:font-[inherit]',
  'tw:cursor-pointer tw:select-none tw:outline-none',
  'tw:hover:not-data-disabled:bg-(--ui-hover) tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
  listFocusRingClasses,
].join(' ')

export const expansionChevronClasses =
  'tw:ms-auto tw:shrink-0 tw:transition-transform tw:duration-150 tw:motion-reduce:transition-none tw:group-data-open:rotate-180'

export const expansionPanelContentClasses = [
  'tw:h-(--accordion-panel-height) tw:overflow-hidden tw:transition-[height] tw:duration-150 tw:motion-reduce:transition-none',
  'tw:data-starting-style:h-0 tw:data-ending-style:h-0',
].join(' ')

export const expansionTextClasses =
  'tw:px-(--ui-control-px) tw:pt-1 tw:pb-3 tw:text-(length:--ui-font-size)'
