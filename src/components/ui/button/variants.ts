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
export type UiButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text'

/** `bar` is `sm` for a mouse and 44px for touch, for a bar with that height */
export type UiButtonSize = 'md' | 'sm' | 'bar'

export interface ButtonClassOptions {
  size?: UiButtonSize
  icon?: boolean
  grouped?: boolean
  vertical?: boolean
}

const base = [
  'tw:relative tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:gap-(--ui-control-gap)',
  'tw:border-solid tw:border-(length:--ui-button-border-width)',
  'tw:text-(length:--ui-font-size) tw:font-medium tw:leading-none tw:whitespace-nowrap',
  'tw:[text-transform:var(--ui-button-transform)] tw:tracking-(--ui-button-tracking)',
  'tw:cursor-pointer tw:select-none tw:transition-colors',
  focusRingClasses(),
  'tw:data-disabled:not-data-loading:opacity-50 tw:data-disabled:cursor-not-allowed',
  'tw:data-pending:cursor-progress tw:data-loading:cursor-progress',
].join(' ')

const sizes: Record<UiButtonSize, string> = {
  md: 'tw:h-(--ui-control-height) tw:min-w-(--ui-control-height) tw:px-(--ui-control-px)',
  sm: 'tw:h-(--ui-control-height-sm) tw:min-w-(--ui-control-height-sm) tw:px-(--ui-control-px-sm)',
  bar: 'tw:h-(--ui-control-height-bar) tw:min-w-(--ui-control-height-bar) tw:px-(--ui-control-px-sm)',
}

const iconSizes: Record<UiButtonSize, string> = {
  md: 'tw:size-(--ui-control-height) tw:p-0',
  sm: 'tw:size-(--ui-control-height-sm) tw:p-0',
  bar: 'tw:h-(--ui-control-height-bar) tw:w-[var(--ui-bar-button-width,var(--ui-control-height-bar))] tw:min-w-(--ui-control-height-sm) tw:max-w-(--ui-control-height-bar) tw:p-0 tw:basis-[var(--ui-bar-button-basis,auto)] tw:grow-[var(--ui-bar-button-grow,0)]',
}

/**
 * For a bar that wraps: an icon button of size `bar` counts as wide as a small
 * one, so the bar gets no extra row, and takes the room that is left over.
 */
export const wrappingBarClasses =
  'tw:[--ui-bar-button-basis:var(--ui-control-height-sm)] tw:[--ui-bar-button-grow:1000]'

const hover =
  'tw:hover:not-data-disabled:not-data-pressed:not-data-active:bg-(--ui-hover)'

// On its tint the text is mixed as --ui-active-text is, also when it has a colour
// of its own
const outlinedOpenText =
  'tw:data-open:text-[color-mix(in_srgb,var(--ui-button-outlined-text)_80%,var(--ui-contrast))]'

const variants: Record<UiButtonVariant, string> = {
  filled:
    'tw:border-transparent tw:bg-(--ui-button-filled-bg) tw:text-(--ui-button-filled-text) tw:hover:not-data-disabled:bg-(--ui-button-filled-hover-bg) tw:hover:not-data-disabled:brightness-(--ui-button-filled-hover-brightness)',
  tonal:
    'tw:border-transparent tw:bg-(--ui-button-tonal-bg) tw:text-(--ui-button-tonal-text) tw:hover:not-data-disabled:brightness-95 tw:dark:hover:not-data-disabled:brightness-125',
  outlined: `tw:bg-transparent tw:text-(--ui-button-outlined-text) tw:border-(--ui-button-outlined-border) ${hover} tw:data-open:bg-(--ui-active) ${outlinedOpenText} tw:data-active:bg-(--ui-active) tw:data-active:text-(--ui-active-text)`,
  text: `tw:border-transparent tw:bg-transparent tw:text-(--ui-button-text-text) ${hover} tw:data-open:bg-(--ui-active) tw:data-active:bg-(--ui-active)`,
}

// By type, not by child: the closed popup of a tooltip or menu stays in the
// group as a hidden <div> next to its button.
function corners(icon: boolean, grouped: boolean, vertical: boolean): string {
  if (grouped && vertical) {
    return [
      'tw:rounded-none tw:first-of-type:rounded-t-(--ui-radius-control) tw:last-of-type:rounded-b-(--ui-radius-control)',
      'tw:not-first-of-type:-mt-(--ui-button-border-width) tw:focus-visible:z-10',
    ].join(' ')
  }
  if (grouped) {
    return [
      'tw:rounded-none tw:first-of-type:rounded-s-(--ui-radius-control) tw:last-of-type:rounded-e-(--ui-radius-control)',
      'tw:not-first-of-type:-ms-(--ui-button-border-width) tw:focus-visible:z-10',
    ].join(' ')
  }
  return icon
    ? 'tw:rounded-(--ui-radius-icon-button)'
    : 'tw:rounded-(--ui-radius-control)'
}

/** The size of the icons in a button */
export function buttonIconSize(size: UiButtonSize): 'sm' | 'md' {
  return size === 'md' ? 'md' : 'sm'
}

/**
 * An invisible area of at least --ui-target-size, for a control that is drawn
 * smaller. It counts where nothing else gets the finger: not outside an
 * ancestor with `overflow: hidden`, and not under a neighbour that is less
 * than the difference away. Check it with `measureTouchAreas` in a test.
 */
export function touchTargetClasses(): string {
  return "tw:before:absolute tw:before:top-1/2 tw:before:left-1/2 tw:before:-translate-1/2 tw:before:size-full tw:before:min-w-(--ui-target-size) tw:before:min-h-(--ui-target-size) tw:before:content-['']"
}

/** The focus ring of controls: --ui-ring, --ui-ring-width wide. */
export function focusRingClasses(): string {
  return 'tw:focus-visible:outline-solid tw:focus-visible:outline-(length:--ui-ring-width) tw:focus-visible:outline-offset-(--ui-ring-offset) tw:focus-visible:outline-(--ui-ring)'
}

export function buttonClasses(
  variant: UiButtonVariant = 'text',
  {
    size = 'md',
    icon = false,
    grouped = false,
    vertical = false,
  }: ButtonClassOptions = {},
): string {
  return [
    base,
    icon ? iconSizes[size] : sizes[size],
    corners(icon, grouped, vertical),
    variants[variant],
    size !== 'md' || icon ? touchTargetClasses() : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export type UiToggleVariant = 'outlined' | 'text'

const toggleVariants: Record<UiToggleVariant, string> = {
  outlined:
    'tw:not-data-pressed:text-[var(--ui-toggle-text,var(--ui-button-outlined-text))] tw:data-pressed:border-(--ui-toggle-pressed-border)',
  text: 'tw:not-data-pressed:text-[var(--ui-toggle-text,var(--ui-button-text-text))] tw:data-pressed:border-(--ui-toggle-pressed-bg)',
}

// A tint alone doesn't tell pressed from not pressed at 3:1, so by default a
// pressed toggle looks like a filled button. A preset can change that with
// --ui-toggle-*.
export function toggleClasses(
  variant: UiToggleVariant = 'outlined',
  options: ButtonClassOptions = {},
): string {
  return [
    buttonClasses(variant, options),
    toggleVariants[variant],
    'tw:data-pressed:z-[1] tw:data-pressed:bg-(--ui-toggle-pressed-bg) tw:data-pressed:text-(--ui-toggle-pressed-text)',
  ].join(' ')
}
