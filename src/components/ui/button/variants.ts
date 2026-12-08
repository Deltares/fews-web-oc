/**
 * Class strings for buttons, shared with parts that look like a button, such
 * as a menu trigger. Sizes come from the density tokens, corners, border
 * weight, text case and the look of each variant from the style tokens in
 * src/styles/ui.css.
 *
 * The variant is a choice per button: it shows how important the action is.
 * Brands change how a variant looks (--ui-button-filled-bg, …), not which
 * variant a button has.
 */
export type UiButtonVariant = 'filled' | 'outlined' | 'text'

const base = [
  'tw:inline-flex tw:items-center tw:justify-center tw:gap-(--ui-control-gap)',
  'tw:h-(--ui-control-height) tw:min-w-(--ui-control-height) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-button-border-width)',
  'tw:text-(length:--ui-font-size) tw:font-medium tw:leading-none tw:whitespace-nowrap',
  'tw:[text-transform:var(--ui-button-transform)] tw:tracking-(--ui-button-tracking)',
  'tw:cursor-pointer tw:select-none tw:transition-colors',
  focusRingClasses(),
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
  'tw:data-pending:cursor-progress',
].join(' ')

const variants: Record<UiButtonVariant, string> = {
  filled:
    'tw:border-transparent tw:bg-(--ui-button-filled-bg) tw:text-(--ui-button-filled-text) tw:hover:not-data-disabled:brightness-110',
  outlined:
    'tw:bg-transparent tw:text-(--ui-button-outlined-text) tw:border-(--ui-button-outlined-border) tw:hover:not-data-disabled:bg-(--ui-hover) tw:data-open:bg-(--ui-active)',
  text: 'tw:border-transparent tw:bg-transparent tw:text-(--ui-button-text-text) tw:hover:not-data-disabled:bg-(--ui-hover) tw:data-open:bg-(--ui-active)',
}

/** The focus ring of controls: --ui-ring, --ui-ring-width wide. */
export function focusRingClasses(): string {
  return 'tw:focus-visible:outline-solid tw:focus-visible:outline-(length:--ui-ring-width) tw:focus-visible:outline-offset-(--ui-ring-offset) tw:focus-visible:outline-(--ui-ring)'
}

export function buttonClasses(variant: UiButtonVariant = 'text'): string {
  return `${base} ${variants[variant]}`
}
