import { focusRingClasses, touchTargetClasses } from '../button/variants'
import { menuItemClasses, popupClasses } from '../menu/classes'

/**
 * The box of a select. The trigger and the clear button sit side by side in
 * it, since a button can't contain another button.
 */
export const selectBoxClasses = [
  'tw:relative tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:min-w-48',
  'tw:min-h-(--ui-control-height) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:hover:not-has-data-disabled:bg-(--ui-hover)',
  'tw:has-[[data-slot=select-trigger]:focus-visible]:outline-solid tw:has-[[data-slot=select-trigger]:focus-visible]:outline-(length:--ui-ring-width) tw:has-[[data-slot=select-trigger]:focus-visible]:outline-offset-(--ui-ring-offset) tw:has-[[data-slot=select-trigger]:focus-visible]:outline-(--ui-ring)',
  'tw:has-[[data-slot=select-trigger][data-open]]:border-(--ui-brand)',
  'tw:has-[[data-slot=select-trigger][aria-invalid=true]]:border-(--ui-error) tw:in-data-invalid:border-(--ui-error)',
  'tw:has-data-disabled:opacity-50',
].join(' ')

/** The trigger; its hit area covers the whole box, except the clear button */
export const selectTriggerClasses = [
  'tw:flex tw:flex-1 tw:min-w-0 tw:items-center tw:gap-(--ui-control-gap) tw:self-stretch tw:px-0 tw:py-1',
  'tw:border-0 tw:bg-transparent tw:text-inherit tw:text-(length:--ui-font-size) tw:outline-none',
  'tw:cursor-pointer tw:data-disabled:cursor-not-allowed',
  "tw:before:absolute tw:before:inset-0 tw:before:content-['']",
].join(' ')

/** The selected values of a multiple select or autocomplete, as chips */
export const selectChipsClasses =
  'tw:flex tw:min-w-0 tw:flex-1 tw:flex-wrap tw:items-center tw:gap-1'

/** A selected value; not a UiChip, which is a toggle button */
export const selectChipClasses = [
  'tw:inline-flex tw:items-center tw:gap-1 tw:h-(--ui-chip-height) tw:px-2',
  'tw:rounded-(--ui-radius-chip) tw:bg-(--ui-active) tw:text-(--ui-active-text)',
  'tw:text-xs tw:font-medium tw:whitespace-nowrap',
].join(' ')

export const selectChipRemoveClasses = [
  'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:border-0 tw:bg-transparent tw:p-0',
  'tw:cursor-pointer tw:text-current tw:rounded-full',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

export const selectSearchInputClasses = [
  'tw:w-full tw:h-(--ui-control-height-sm) tw:px-(--ui-control-px-sm)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:placeholder:text-(--ui-muted)',
  focusRingClasses(),
].join(' ')

/** A live region, so it stays rendered; without padding while empty */
export const selectEmptyClasses =
  'tw:px-(--ui-control-px) tw:py-2 tw:empty:p-0 tw:text-(length:--ui-font-size) tw:text-(--ui-muted)'

export const selectContentClasses = `${popupClasses} tw:min-w-(--anchor-width)`

export const selectItemClasses = `${menuItemClasses} tw:data-selected:font-semibold`
