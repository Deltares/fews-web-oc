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
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:has-[input:focus-visible]:outline-solid tw:has-[input:focus-visible]:outline-(length:--ui-ring-width) tw:has-[input:focus-visible]:outline-offset-(--ui-ring-offset) tw:has-[input:focus-visible]:outline-(--ui-ring)',
  'tw:has-[input[aria-invalid=true]]:border-(--ui-error) tw:in-data-invalid:border-(--ui-error)',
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

/** The label next to a checkbox or switch */
export const fieldInlineLabelClasses =
  'tw:cursor-pointer tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface) tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed'

export const textareaClasses = [
  'tw:block tw:w-full tw:min-w-0 tw:min-h-11 tw:px-(--ui-control-px) tw:py-2',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size) tw:font-sans',
  'tw:placeholder:text-(--ui-muted) tw:resize-y',
  'tw:disabled:opacity-50 tw:disabled:cursor-not-allowed',
  'tw:aria-invalid:border-(--ui-error)',
  focusRingClasses(),
].join(' ')

export const textareaClearClasses = `tw:absolute tw:end-2 tw:top-2 ${fieldClearBaseClasses}`

export const checkboxClasses = [
  'tw:relative tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:size-5 tw:p-0',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-surface) tw:cursor-pointer tw:transition-colors',
  'tw:data-checked:border-(--ui-brand) tw:data-checked:bg-(--ui-brand)',
  'tw:data-indeterminate:border-(--ui-brand) tw:data-indeterminate:bg-(--ui-brand)',
  'tw:aria-invalid:border-(--ui-error)',
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

export const switchClasses = [
  'tw:relative tw:inline-flex tw:shrink-0 tw:items-center tw:h-6 tw:w-10 tw:p-0.5',
  'tw:rounded-full tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-switch-bg) tw:cursor-pointer tw:transition-colors',
  'tw:data-checked:border-(--ui-brand) tw:data-checked:bg-(--ui-brand)',
  'tw:aria-invalid:border-(--ui-error)',
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

export const switchThumbClasses = [
  'tw:block tw:size-4 tw:rounded-full tw:bg-(--ui-switch-thumb) tw:transition-transform',
  'tw:data-checked:translate-x-4 tw:data-checked:bg-(--ui-brand-contrast)',
  'tw:motion-reduce:transition-none',
].join(' ')

export type UiSliderOrientation = 'horizontal' | 'vertical'

export function sliderControlClasses(orientation: UiSliderOrientation) {
  return [
    'tw:relative tw:flex tw:items-center tw:cursor-pointer tw:touch-none',
    orientation === 'vertical'
      ? 'tw:w-6 tw:h-40 tw:justify-center'
      : 'tw:h-6 tw:w-full',
    touchTargetClasses(),
  ].join(' ')
}

export function sliderTrackClasses(orientation: UiSliderOrientation) {
  return orientation === 'vertical'
    ? 'tw:relative tw:h-full tw:w-1 tw:rounded-full tw:bg-(--ui-control-border)'
    : 'tw:relative tw:h-1 tw:w-full tw:rounded-full tw:bg-(--ui-control-border)'
}

export function sliderIndicatorClasses(orientation: UiSliderOrientation) {
  return orientation === 'vertical'
    ? 'tw:w-full tw:rounded-full tw:bg-(--ui-brand)'
    : 'tw:h-full tw:rounded-full tw:bg-(--ui-brand)'
}

export const sliderThumbClasses = [
  'tw:size-4 tw:-translate-1/2 tw:rounded-full',
  'tw:border-solid tw:border-2 tw:border-(--ui-brand) tw:bg-(--ui-surface)',
  'tw:cursor-grab tw:data-dragging:cursor-grabbing',
  'tw:has-[:focus-visible]:outline-solid tw:has-[:focus-visible]:outline-(length:--ui-ring-width) tw:has-[:focus-visible]:outline-offset-(--ui-ring-offset) tw:has-[:focus-visible]:outline-(--ui-ring)',
  touchTargetClasses(),
].join(' ')

export const fileDropzoneClasses = [
  'tw:flex tw:flex-col tw:items-center tw:justify-center tw:gap-2 tw:p-4',
  'tw:rounded-(--ui-radius-container) tw:border-dashed tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface)',
  'tw:data-drag-over:border-(--ui-brand) tw:data-drag-over:bg-(--ui-active)',
  'tw:data-drag-reject:border-(--ui-error)',
  'tw:data-disabled:opacity-50',
].join(' ')

export const fileItemClasses = [
  'tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:min-w-0 tw:w-full tw:min-h-(--ui-control-height-sm) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface)',
].join(' ')

export const colorAreaClasses =
  'tw:relative tw:h-36 tw:w-full tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border) tw:cursor-crosshair tw:touch-none'

export const colorAreaThumbClasses = [
  'tw:size-4 tw:-translate-1/2 tw:rounded-full',
  'tw:border-solid tw:border-2 tw:border-white tw:ring-1 tw:ring-black/30 tw:shadow-(--ui-shadow-raised)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

export const colorSliderClasses =
  'tw:relative tw:h-3 tw:w-full tw:rounded-full tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border) tw:cursor-pointer tw:touch-none'

export const colorSliderThumbClasses = [
  'tw:top-1/2 tw:size-4 tw:-translate-1/2 tw:rounded-full',
  'tw:bg-(--ui-surface) tw:border-solid tw:border-2 tw:border-(--ui-brand) tw:shadow-(--ui-shadow-raised)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

export const colorSwatchClasses =
  'tw:size-(--ui-control-height-sm) tw:shrink-0 tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)'

export const colorInputClasses = [
  'tw:min-w-0 tw:flex-1 tw:h-(--ui-control-height) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size) tw:font-mono',
  focusRingClasses(),
].join(' ')

export const colorSwatchItemClasses = [
  'tw:relative tw:size-6 tw:rounded-(--ui-radius-control) tw:p-0',
  'tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-control-border) tw:cursor-pointer',
  'tw:data-selected:outline-solid tw:data-selected:outline-(length:--ui-ring-width) tw:data-selected:outline-offset-1 tw:data-selected:outline-(--ui-ring)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')
