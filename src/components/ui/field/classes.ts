import { focusRingClasses, touchTargetClasses } from '../button/variants'

export type UiFieldDensity = 'compact' | 'comfortable' | 'touch'

export const fieldRootClasses = 'tw:flex tw:flex-col tw:gap-1 tw:min-w-0'

export const fieldLabelClasses =
  'tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-muted) tw:data-invalid:text-(--ui-error)'

export const fieldHintClasses =
  'tw:m-0 tw:text-(length:--ui-font-size) tw:text-(--ui-muted)'

export const fieldErrorClasses =
  'tw:m-0 tw:text-(length:--ui-font-size) tw:text-(--ui-error)'

export const fieldControlBoxClasses = [
  'tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:min-w-0 tw:w-full',
  'tw:min-h-(--ui-control-height) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:has-[input:focus-visible]:outline-solid tw:has-[input:focus-visible]:outline-(length:--ui-ring-width) tw:has-[input:focus-visible]:outline-offset-(--ui-ring-offset) tw:has-[input:focus-visible]:outline-(--ui-ring)',
  'tw:has-[input[aria-invalid=true]]:border-(--ui-error)',
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
].join(' ')

export const fieldInputClasses = [
  'tw:min-w-0 tw:flex-1 tw:border-0 tw:bg-transparent tw:p-0',
  'tw:text-inherit tw:text-(length:--ui-font-size) tw:outline-none',
  'tw:placeholder:text-(--ui-muted) tw:disabled:cursor-not-allowed',
].join(' ')

export const fieldClearBaseClasses = [
  'tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center',
  'tw:border-0 tw:bg-transparent tw:p-0 tw:rounded-(--ui-radius-icon-button)',
  'tw:cursor-pointer tw:text-(--ui-muted) tw:hover:text-(--ui-on-surface)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

export const fieldClearClasses = `tw:relative ${fieldClearBaseClasses}`

export const fieldStepButtonClasses = [
  'tw:relative tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center',
  'tw:size-(--ui-control-height-sm) tw:border-0 tw:bg-transparent tw:p-0',
  'tw:rounded-(--ui-radius-icon-button) tw:text-(--ui-on-surface)',
  'tw:cursor-pointer tw:hover:not-data-disabled:bg-(--ui-hover)',
  'tw:data-disabled:opacity-40 tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')
