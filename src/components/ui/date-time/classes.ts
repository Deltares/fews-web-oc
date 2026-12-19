import { focusRingClasses, touchTargetClasses } from '../button/variants'
import { popupClasses, popupMotionClasses } from '../menu/classes'

export const calendarPopupClasses = [
  popupClasses,
  'tw:p-3 tw:w-auto tw:max-w-[calc(100vw-1rem)]',
  'tw:data-[presentation=sheet]:max-w-none tw:data-[presentation=sheet]:rounded-t-(--ui-radius-container) tw:data-[presentation=sheet]:rounded-b-none',
  popupMotionClasses,
].join(' ')

export const calendarHeaderClasses =
  'tw:flex tw:items-center tw:justify-between tw:gap-1 tw:mb-2'

export const calendarHeadingClasses =
  'tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-on-surface) tw:text-center tw:flex-1'

export const calendarNavButtonClasses = [
  'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:shrink-0',
  'tw:size-(--ui-control-height-sm) tw:rounded-(--ui-radius-icon-button)',
  'tw:border-0 tw:bg-transparent tw:p-0 tw:text-(--ui-on-surface)',
  'tw:cursor-pointer tw:hover:not-data-disabled:bg-(--ui-hover)',
  'tw:data-disabled:opacity-40 tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

export const calendarSelectClasses = [
  'tw:h-(--ui-control-height-sm) tw:px-1.5 tw:rounded-(--ui-radius-control)',
  'tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:cursor-pointer tw:disabled:opacity-40 tw:disabled:cursor-not-allowed',
  focusRingClasses(),
].join(' ')

export const calendarGridClasses =
  'tw:border-separate tw:border-spacing-y-0.5 tw:border-spacing-x-0'

export const calendarWeekdayClasses =
  'tw:pb-1 tw:text-center tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-muted) tw:w-(--ui-control-height)'

export const calendarDayClasses = [
  'tw:relative tw:text-center tw:align-middle',
  'tw:size-(--ui-control-height) tw:rounded-(--ui-radius-control)',
  'tw:border-solid tw:border-(length:--ui-border-width) tw:border-transparent',
  'tw:bg-transparent tw:p-0 tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface)',
  'tw:cursor-pointer tw:select-none tw:transition-colors',
  'tw:hover:not-data-disabled:not-data-unavailable:not-data-selected:bg-(--ui-hover)',
  'tw:data-outside:text-(--ui-muted) tw:data-outside:opacity-60',
  'tw:data-today:border-(--ui-brand) tw:data-today:font-semibold',
  'tw:data-preview:not-data-range-start:not-data-range-end:bg-(--ui-active) tw:data-preview:not-data-range-start:not-data-range-end:rounded-none',
  'tw:data-selected:not-data-range-middle:bg-(--ui-brand) tw:data-selected:not-data-range-middle:text-(--ui-on-primary)',
  'tw:data-range-middle:bg-(--ui-active) tw:data-range-middle:text-(--ui-on-surface) tw:data-range-middle:rounded-none',
  'tw:data-range-start:bg-(--ui-brand) tw:data-range-start:text-(--ui-on-primary) tw:data-range-start:rounded-s-(--ui-radius-control) tw:data-range-start:rounded-e-none',
  'tw:data-range-end:bg-(--ui-brand) tw:data-range-end:text-(--ui-on-primary) tw:data-range-end:rounded-e-(--ui-radius-control) tw:data-range-end:rounded-s-none',
  'tw:[&[data-range-start][data-range-end]]:rounded-(--ui-radius-control)',
  'tw:data-unavailable:opacity-40 tw:data-unavailable:line-through tw:data-unavailable:cursor-not-allowed',
  'tw:data-disabled:opacity-35 tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
].join(' ')

export const segmentGroupClasses = [
  'tw:inline-flex tw:items-center tw:flex-1 tw:min-w-0 tw:gap-0',
  'tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface) tw:tabular-nums',
].join(' ')

export const segmentClasses = [
  'tw:inline-flex tw:items-center tw:justify-center tw:rounded-xs tw:px-0.5 tw:py-0',
  'tw:border-0 tw:bg-transparent tw:text-inherit tw:text-(length:--ui-font-size) tw:text-center',
  'tw:outline-none tw:select-none tw:caret-transparent',
  'tw:data-[type=year]:w-[4.5ch] tw:data-[type=month]:w-[2.5ch] tw:data-[type=day]:w-[2.5ch]',
  'tw:data-[type=hour]:w-[2.5ch] tw:data-[type=minute]:w-[2.5ch] tw:data-[type=second]:w-[2.5ch]',
  'tw:data-[type=dayPeriod]:w-[3ch]',
  'tw:data-[type=literal]:text-(--ui-muted) tw:data-[type=literal]:px-0 tw:data-[type=literal]:whitespace-pre',
  'tw:data-empty:text-(--ui-muted)',
  'tw:focus-visible:bg-(--ui-brand) tw:focus-visible:text-(--ui-on-primary)',
  'tw:data-disabled:cursor-not-allowed',
].join(' ')

export const datePickerPresetClasses = [
  'tw:inline-flex tw:items-center tw:justify-center tw:px-2 tw:h-(--ui-control-height-sm)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-transparent tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface)',
  'tw:cursor-pointer tw:hover:not-data-disabled:bg-(--ui-hover)',
  'tw:data-selected:bg-(--ui-brand) tw:data-selected:text-(--ui-on-primary) tw:data-selected:border-(--ui-brand)',
  'tw:data-disabled:opacity-40 tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
].join(' ')

export const calendarClasses =
  'tw:inline-flex tw:w-fit tw:flex-col tw:gap-2 tw:select-none tw:data-disabled:opacity-50'

/** The month and year selects in the calendar header */
export const calendarMonthYearClasses =
  'tw:flex tw:items-center tw:justify-center tw:gap-1 tw:flex-1'

/** The month grids, side by side when there is room */
export const calendarMonthsClasses = 'tw:flex tw:flex-wrap tw:gap-4'

/** A section under the calendar in a popup: times or presets */
export const calendarFooterClasses =
  'tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:pt-2 tw:border-t tw:border-t-(--ui-border) tw:border-x-0 tw:border-b-0 tw:border-solid'

export const calendarPresetsClasses = `${calendarFooterClasses} tw:gap-1.5`

export const popupTimeLabelClasses =
  'tw:text-(length:--ui-font-size) tw:text-(--ui-muted)'

/** The box around a time input in a calendar popup */
export const popupTimeBoxClasses = [
  'tw:inline-flex tw:items-center tw:h-(--ui-control-height-sm) tw:px-2',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border) tw:bg-(--ui-surface)',
].join(' ')

export const rangeSeparatorClasses = 'tw:text-(--ui-muted) tw:shrink-0'

/** The start and end inputs of a range, wrapping when narrow */
export const rangeInputsClasses =
  'tw:inline-flex tw:items-center tw:flex-1 tw:min-w-0 tw:gap-1.5 tw:flex-wrap'

/** The segments of one end of a range: as wide as their text */
export const rangeSegmentGroupClasses =
  'tw:inline-flex tw:items-center tw:gap-0 tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface) tw:tabular-nums'

export const timeZoneBadgeClasses =
  'tw:shrink-0 tw:text-(length:--ui-font-size) tw:text-(--ui-muted) tw:select-none'

export const periodPickerClasses =
  'tw:inline-flex tw:flex-col tw:gap-2 tw:select-none tw:w-64'

export const periodGridClasses = 'tw:w-full tw:table-fixed tw:border-collapse'

/** Rows after the first get the gap that the grid used to add */
export const periodRowClasses = 'tw:not-first:*:pt-1'

export const periodCellClasses = [
  'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:w-full',
  'tw:h-(--ui-control-height) tw:px-2 tw:rounded-(--ui-radius-control)',
  'tw:border-solid tw:border-(length:--ui-border-width) tw:border-transparent',
  'tw:bg-transparent tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface)',
  'tw:cursor-pointer tw:select-none tw:transition-colors',
  'tw:hover:not-data-selected:bg-(--ui-hover)',
  'tw:data-today:border-(--ui-brand) tw:data-today:font-semibold',
  'tw:data-range-middle:bg-(--ui-active) tw:data-range-middle:rounded-none',
  'tw:data-range-start:bg-(--ui-brand) tw:data-range-start:text-(--ui-on-primary) tw:data-range-start:rounded-s-(--ui-radius-control) tw:data-range-start:rounded-e-none',
  'tw:data-range-end:bg-(--ui-brand) tw:data-range-end:text-(--ui-on-primary) tw:data-range-end:rounded-e-(--ui-radius-control) tw:data-range-end:rounded-s-none',
  'tw:[&[data-range-start][data-range-end]]:rounded-(--ui-radius-control)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')
