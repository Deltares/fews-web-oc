import { focusRingClasses, touchTargetClasses } from '../button/variants'

export const segmentedControlClasses = [
  'tw:relative tw:isolate tw:inline-flex tw:items-stretch tw:gap-0.5 tw:p-0.5',
  'tw:rounded-(--ui-radius-control) tw:bg-[color-mix(in_srgb,var(--ui-contrast)_6%,transparent)]',
  'tw:data-[orientation=vertical]:flex-col',
  'tw:data-disabled:opacity-50',
].join(' ')

export const segmentedIndicatorClasses = [
  'tw:absolute tw:-z-1 tw:rounded-[calc(var(--ui-radius-control)-2px)]',
  'tw:top-(--segmented-control-indicator-top) tw:left-(--segmented-control-indicator-left)',
  'tw:w-(--segmented-control-indicator-width) tw:h-(--segmented-control-indicator-height)',
  'tw:bg-(--ui-surface-raised) tw:dark:bg-[color-mix(in_srgb,var(--ui-contrast)_14%,var(--ui-surface-raised))]',
  'tw:shadow-(--ui-shadow-raised) tw:inset-ring tw:inset-ring-(--ui-border)',
  'tw:transition-[top,left,width,height] tw:duration-200 tw:motion-reduce:transition-none',
  'tw:data-[activation-direction=none]:transition-none tw:not-data-visible:hidden',
].join(' ')

export const segmentedItemClasses = [
  'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:gap-(--ui-control-gap)',
  'tw:m-0 tw:min-h-(--ui-control-height-sm) tw:px-(--ui-control-px-sm) tw:border-0 tw:bg-transparent',
  'tw:rounded-[calc(var(--ui-radius-control)-2px)]',
  'tw:text-(length:--ui-font-size) tw:leading-none tw:whitespace-nowrap',
  'tw:text-(--ui-muted) tw:cursor-pointer tw:select-none tw:transition-colors',
  'tw:hover:not-data-disabled:not-data-checked:text-(--ui-on-surface)',
  'tw:data-checked:text-(--ui-on-surface) tw:data-checked:font-medium',
  'tw:data-disabled:text-(--ui-disabled) tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

// Without text there is no bold to mark the checked item, so its icon is coloured
export const segmentedIconItemClasses =
  'tw:data-checked:not-data-disabled:text-(--ui-active-text)'

export const segmentedCountClasses =
  'tw:text-xs tw:tabular-nums tw:text-(--ui-muted)'
