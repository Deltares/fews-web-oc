/**
 * Class strings for buttons, shared with parts that look like a button, such
 * as a menu trigger. Sizes come from the density tokens in src/styles/ui.css.
 */
export type UiButtonVariant = 'filled' | 'outlined' | 'text'

const base = [
  'tw:inline-flex tw:items-center tw:justify-center tw:gap-(--ui-control-gap)',
  'tw:h-(--ui-control-height) tw:min-w-(--ui-control-height) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius) tw:border',
  'tw:text-(length:--ui-font-size) tw:font-medium tw:leading-none tw:whitespace-nowrap',
  'tw:cursor-pointer tw:select-none tw:transition-colors',
  'tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-(--ui-ring)',
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
  'tw:data-pending:cursor-progress',
].join(' ')

const variants: Record<UiButtonVariant, string> = {
  filled:
    'tw:border-transparent tw:bg-(--ui-brand) tw:text-(--ui-brand-contrast) tw:hover:not-data-disabled:brightness-110',
  outlined:
    'tw:bg-transparent tw:text-(--ui-brand) tw:border-(--ui-border) tw:hover:not-data-disabled:bg-(--ui-hover) tw:data-open:bg-(--ui-active)',
  text: 'tw:border-transparent tw:bg-transparent tw:text-(--ui-on-surface) tw:hover:not-data-disabled:bg-(--ui-hover) tw:data-open:bg-(--ui-active)',
}

export function buttonClasses(variant: UiButtonVariant = 'text'): string {
  return `${base} ${variants[variant]}`
}
