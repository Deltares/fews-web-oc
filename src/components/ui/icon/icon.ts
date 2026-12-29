/**
 * Classes and sizes of UiIcon. The icon is a 1em square: the size is its
 * font size, so the MDI glyph and a resource image fill the same box.
 */

/** A square box centred on the text, like Vuetify's .v-icon */
export const iconBaseClasses = [
  'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:align-middle',
  'tw:size-[1em] tw:min-w-[1em] tw:leading-none tw:tracking-normal tw:indent-0 tw:text-center',
  'tw:select-none',
].join(' ')

export type UiIconColor =
  | 'primary'
  | 'secondary'
  | 'muted'
  | 'disabled'
  | 'error'
  | 'warning'
  | 'success'
  | 'info'

export const iconColorClasses: Record<UiIconColor, string> = {
  primary: 'tw:text-primary',
  secondary: 'tw:text-secondary',
  muted: 'tw:text-muted',
  disabled: 'tw:text-disabled',
  error: 'tw:text-error',
  // Plain warning is below 3:1 on a light surface
  warning: 'tw:text-warning-text',
  success: 'tw:text-success',
  info: 'tw:text-info',
}

/**
 * `sm`, `md` and `lg` follow the density (--ui-icon-size-sm, --ui-icon-size,
 * --ui-icon-size-lg in src/styles/ui.css). A number, or a string of digits,
 * is px; another string is a CSS length (`1.5em`, `1.25rem`); `inherit`
 * keeps the font size of the parent (or what a container sets).
 */
export type UiIconSize = 'sm' | 'md' | 'lg' | 'inherit' | number | (string & {})

const densitySizes: Record<string, string> = {
  sm: 'tw:text-(length:--ui-icon-size-sm)',
  md: 'tw:text-(length:--ui-icon-size)',
  lg: 'tw:text-(length:--ui-icon-size-lg)',
}

export function iconSize(size: UiIconSize | undefined): {
  class?: string
  style?: { fontSize: string }
} {
  if (size === undefined || size === '') return { class: densitySizes.md }
  if (typeof size === 'number' || /^\d+(\.\d+)?$/.test(size)) {
    return { style: { fontSize: `${size}px` } }
  }
  if (size === 'inherit') return {}
  const densitySize = densitySizes[size]
  return densitySize ? { class: densitySize } : { style: { fontSize: size } }
}
