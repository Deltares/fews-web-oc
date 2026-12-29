import type { ToastType } from '@ui-sdk/vue/toast'

/** The same icons as `UiAlert`; a spinner for `loading` */
export const toastIcons: Partial<Record<ToastType, string>> = {
  info: 'mdi-information',
  success: 'mdi-check-circle',
  warning: 'mdi-alert-circle',
  error: 'mdi-close-circle',
}

// Only the toasts take the pointer: the region stays on the page when it is
// empty and would cover the controls under it
export const toastRegionClasses = [
  'tw:w-[min(24rem,100vw)] tw:p-4 tw:outline-none tw:pointer-events-none',
  'tw:[&>ol]:flex tw:[&>ol]:flex-col tw:[&>ol]:gap-2',
  'tw:data-[side=bottom]:[&>ol]:flex-col-reverse',
].join(' ')

const toastColors = [
  'tw:bg-(--ui-surface-variant) tw:text-(--ui-on-surface-variant)',
  'tw:data-[type=info]:bg-(--ui-info) tw:data-[type=info]:text-(--ui-on-info) tw:data-[type=info]:[--ui-hover:rgb(0_0_0/0.06)]',
  'tw:data-[type=success]:bg-(--ui-success) tw:data-[type=success]:text-(--ui-on-success) tw:data-[type=success]:[--ui-hover:rgb(0_0_0/0.06)]',
  'tw:data-[type=warning]:bg-(--ui-warning) tw:data-[type=warning]:text-(--ui-on-warning) tw:data-[type=warning]:[--ui-hover:rgb(0_0_0/0.06)]',
  'tw:data-[type=error]:bg-(--ui-error) tw:data-[type=error]:text-(--ui-on-error) tw:data-[type=error]:[--ui-hover:rgb(0_0_0/0.06)]',
].join(' ')

export const toastClasses = [
  'tw:pointer-events-auto tw:flex tw:items-start tw:gap-(--ui-control-gap) tw:ps-4 tw:pe-1 tw:py-1',
  'tw:min-h-(--ui-control-height) tw:rounded-(--ui-radius-container) tw:shadow-(--ui-shadow)',
  'tw:text-(length:--ui-font-size) tw:select-none',
  toastColors,
  'tw:[--ui-button-text-text:currentColor] tw:[--ui-hover:color-mix(in_srgb,currentColor_8%,transparent)]',
  'tw:[translate:var(--toast-swipe-x,0px)_var(--toast-swipe-y,0px)]',
  'tw:transition-[opacity,translate] tw:duration-200 tw:motion-reduce:transition-none',
  'tw:data-starting-style:opacity-0 tw:data-ending-style:opacity-0',
  'tw:data-swiping:transition-none',
].join(' ')
