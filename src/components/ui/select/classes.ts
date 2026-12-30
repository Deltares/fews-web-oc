import { focusRingClasses, touchTargetClasses } from '../button/variants'
import { menuItemClasses, popupClasses } from '../menu/classes'
import { fieldClearBaseClasses } from '../field/classes'

/**
 * The trigger is the bordered box. The clear button can't be inside it (a
 * button can't contain another button), so it sits on top of a spacer at the
 * end of the trigger, before the chevron.
 */
export const selectTriggerClasses = [
  'tw:inline-flex tw:flex-1 tw:items-center tw:gap-(--ui-control-gap) tw:min-w-0',
  'tw:min-h-(--ui-control-height) tw:px-(--ui-control-px) tw:py-1',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:cursor-pointer tw:hover:not-data-disabled:bg-(--ui-hover)',
  focusRingClasses(),
  'tw:data-open:border-(--ui-brand) tw:aria-invalid:border-(--ui-error) tw:in-data-invalid:border-(--ui-error)',
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
].join(' ')

/** Keeps room in the trigger for the clear button */
export const selectClearSpacerClasses = 'tw:shrink-0 tw:w-(--ui-icon-size-sm)'

export const selectClearClasses = [
  fieldClearBaseClasses,
  'tw:absolute tw:top-1/2 tw:-translate-y-1/2 tw:z-1',
  'tw:end-[calc(var(--ui-control-px)+var(--ui-border-width)+var(--ui-icon-size-sm)+var(--ui-control-gap))]',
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
  'tw:w-full tw:h-(--ui-control-height-bar) tw:px-(--ui-control-px-sm)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:placeholder:text-(--ui-muted)',
  focusRingClasses(),
].join(' ')

/** A live region, so it stays rendered; without padding while empty */
export const selectEmptyClasses =
  'tw:px-(--ui-control-px) tw:py-2 tw:empty:p-0 tw:text-(length:--ui-font-size) tw:text-(--ui-muted)'

export const selectContentClasses = `${popupClasses} tw:min-w-(--anchor-width)`

export const selectItemClasses = `${menuItemClasses} tw:data-selected:font-semibold`

/** An item's icon or short badge, as wide as an icon */
export const selectItemIconClasses =
  'tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:min-w-(--ui-icon-size) tw:text-[0.75em] tw:font-medium tw:text-(--ui-muted)'
