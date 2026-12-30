import { focusRingClasses, touchTargetClasses } from '../button/variants'

export const segmentedControlClasses = [
  'tw:relative tw:isolate tw:inline-flex tw:items-stretch tw:gap-(--ui-segmented-inset) tw:p-(--ui-segmented-inset)',
  'tw:rounded-(--ui-radius-control) tw:bg-(--ui-segmented-bg) tw:shadow-(--ui-segmented-shadow)',
  'tw:data-[orientation=vertical]:flex-col',
  'tw:data-disabled:opacity-50',
].join(' ')

export const segmentedIndicatorClasses = [
  'tw:absolute tw:-z-1 tw:rounded-[calc(var(--ui-radius-control)-var(--ui-segmented-inset))]',
  'tw:top-(--segmented-control-indicator-top) tw:left-(--segmented-control-indicator-left)',
  'tw:w-(--segmented-control-indicator-width) tw:h-(--segmented-control-indicator-height)',
  'tw:bg-(--ui-segmented-checked-bg) tw:shadow-(--ui-segmented-checked-shadow)',
  'tw:transition-[top,left,width,height] tw:duration-200 tw:motion-reduce:transition-none',
  'tw:data-[activation-direction=none]:transition-none tw:not-data-visible:hidden',
].join(' ')

export const segmentedItemClasses = [
  'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:gap-(--ui-control-gap)',
  'tw:m-0 tw:px-(--ui-control-px-sm) tw:border-0 tw:bg-transparent',
  'tw:rounded-[calc(var(--ui-radius-control)-var(--ui-segmented-inset))]',
  'tw:text-(length:--ui-font-size) tw:leading-none tw:whitespace-nowrap',
  'tw:text-(--ui-muted) tw:cursor-pointer tw:select-none tw:transition-colors',
  'tw:hover:not-data-disabled:not-data-checked:text-(--ui-on-surface)',
  'tw:data-checked:text-(--ui-on-surface) tw:data-checked:font-medium',
  'tw:data-disabled:text-(--ui-disabled) tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

export type UiSegmentedSize = 'sm' | 'bar'

/** With `bar` the control is as high as the buttons of that size, for touch */
export const segmentedItemSizes: Record<UiSegmentedSize, string> = {
  sm: 'tw:min-h-(--ui-control-height-sm)',
  bar: 'tw:min-h-[max(var(--ui-control-height-sm),calc(var(--ui-control-height-bar)-2*var(--ui-segmented-inset)))]',
}

// Without text there is no bold to mark the checked item, so its icon is coloured
export const segmentedIconItemClasses =
  'tw:data-checked:not-data-disabled:text-(--ui-active-text)'

export const segmentedCountClasses =
  'tw:text-xs tw:tabular-nums tw:text-(--ui-muted)'
