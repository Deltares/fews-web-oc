/**
 * Class strings for buttons, shared with parts that look like a button, such
 * as a menu trigger or a toggle. Sizes come from the density tokens, corners,
 * border weight, text case and the look of each variant from the style
 * tokens in src/styles/ui.css.
 *
 * The variant is a choice per button: it shows how important the action is.
 * Brands change how a variant looks (--ui-button-filled-bg, …), not which
 * variant a button has.
 */
export type UiButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text'

/** `md` follows --ui-control-height, `sm` --ui-control-height-sm */
export type UiButtonSize = 'md' | 'sm'

export interface ButtonClassOptions {
  size?: UiButtonSize
  /** A square button with only an icon */
  icon?: boolean
  /** In a button or toggle group, which owns the outer corners */
  grouped?: boolean
  /** The group stacks its buttons vertically */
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
}

const iconSizes: Record<UiButtonSize, string> = {
  md: 'tw:size-(--ui-control-height) tw:p-0',
  sm: 'tw:size-(--ui-control-height-sm) tw:p-0',
}

/** Hover, unless the button already shows that it is pressed or active */
const hover =
  'tw:hover:not-data-disabled:not-data-pressed:not-data-active:bg-(--ui-hover)'

const variants: Record<UiButtonVariant, string> = {
  filled:
    'tw:border-transparent tw:bg-(--ui-button-filled-bg) tw:text-(--ui-button-filled-text) tw:hover:not-data-disabled:brightness-110',
  tonal:
    'tw:border-transparent tw:bg-(--ui-button-tonal-bg) tw:text-(--ui-button-tonal-text) tw:hover:not-data-disabled:brightness-95 tw:dark:hover:not-data-disabled:brightness-125',
  outlined: `tw:bg-transparent tw:text-(--ui-button-outlined-text) tw:border-(--ui-button-outlined-border) ${hover} tw:data-open:bg-(--ui-active) tw:data-active:bg-(--ui-active)`,
  text: `tw:border-transparent tw:bg-transparent tw:text-(--ui-button-text-text) ${hover} tw:data-open:bg-(--ui-active) tw:data-active:bg-(--ui-active)`,
}

/**
 * Corners: the control radius, round for icon buttons (except with the
 * square shape). In a group only the outer corners of the first and last
 * button are rounded, and neighbours share their border.
 */
function corners(icon: boolean, grouped: boolean, vertical: boolean): string {
  if (grouped && vertical) {
    return [
      'tw:rounded-none tw:first:rounded-t-(--ui-radius-control) tw:last:rounded-b-(--ui-radius-control)',
      'tw:not-first:-mt-(--ui-button-border-width) tw:focus-visible:z-10',
    ].join(' ')
  }
  if (grouped) {
    return [
      'tw:rounded-none tw:first:rounded-s-(--ui-radius-control) tw:last:rounded-e-(--ui-radius-control)',
      'tw:not-first:-ms-(--ui-button-border-width) tw:focus-visible:z-10',
    ].join(' ')
  }
  return icon
    ? 'tw:rounded-(--ui-radius-icon-button)'
    : 'tw:rounded-(--ui-radius-control)'
}

/**
 * An invisible hit area of at least --ui-target-size (44px for touch, 0 for
 * a mouse) around controls that are drawn smaller than that.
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
    size === 'sm' || icon ? touchTargetClasses() : '',
  ]
    .filter(Boolean)
    .join(' ')
}

/** Variants of toggles: a pressed toggle gets the active tint and brand text */
export type UiToggleVariant = 'outlined' | 'text'

/** Classes of a toggle (ui-sdk.dev Toggle sets data-pressed) */
export function toggleClasses(
  variant: UiToggleVariant = 'outlined',
  options: ButtonClassOptions = {},
): string {
  return [
    buttonClasses(variant, options),
    'tw:data-pressed:bg-(--ui-active) tw:data-pressed:text-(--ui-brand)',
  ].join(' ')
}
