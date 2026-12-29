import { inject, provide, type InjectionKey } from 'vue'
import { focusRingClasses, touchTargetClasses } from '../button/variants'

export type UiTokenColor =
  | 'neutral'
  | 'primary'
  | 'secondary'
  | 'error'
  | 'warning'
  | 'success'
  | 'info'

const tokenColors: ReadonlySet<string> = new Set([
  'neutral',
  'primary',
  'secondary',
  'error',
  'warning',
  'success',
  'info',
])

// A colour that isn't a token, e.g. from the FEWS configuration, gets black or
// white text, whichever has the most contrast with it.
export function chipColorStyle(color: UiTokenColor | (string & {})) {
  if (color === 'neutral') {
    return {
      '--ui-chip-color': 'var(--ui-on-surface)',
      '--ui-chip-on-color': 'var(--ui-surface)',
    }
  }
  if (tokenColors.has(color)) {
    return {
      '--ui-chip-color': `var(--ui-${color})`,
      '--ui-chip-on-color': `var(--ui-on-${color})`,
    }
  }
  return {
    '--ui-chip-color': color,
    '--ui-chip-on-color': `oklch(from ${color} clamp(0, (0.57 - l) * 1000, 1) 0 0)`,
  }
}

export type UiChipVariant = 'tonal' | 'filled' | 'outlined' | 'text'

const chipVariants: Record<UiChipVariant, string> = {
  tonal:
    'tw:border-transparent tw:bg-[color-mix(in_srgb,var(--ui-chip-color)_12%,transparent)] tw:text-[color-mix(in_srgb,var(--ui-chip-color)_60%,var(--ui-contrast))]',
  filled:
    'tw:border-transparent tw:bg-(--ui-chip-color) tw:text-(--ui-chip-on-color)',
  outlined:
    'tw:border-(--ui-chip-color) tw:bg-transparent tw:text-[color-mix(in_srgb,var(--ui-chip-color)_60%,var(--ui-contrast))]',
  text: 'tw:border-transparent tw:bg-transparent tw:text-[color-mix(in_srgb,var(--ui-chip-color)_60%,var(--ui-contrast))]',
}

/** The look of a chip; with `chipColorStyle` for its colour */
export function chipClasses(variant: UiChipVariant = 'tonal', square = false) {
  return [
    'tw:relative tw:inline-flex tw:shrink-0 tw:items-center tw:gap-1 tw:align-middle',
    'tw:h-(--ui-chip-height) tw:px-[calc(var(--ui-chip-height)/2.5)]',
    'tw:border-solid tw:border-(length:--ui-border-width)',
    'tw:text-[calc(var(--ui-font-size)-0.125rem)] tw:leading-none tw:whitespace-nowrap',
    'tw:data-disabled:opacity-50',
    square
      ? 'tw:rounded-(--ui-radius-control)'
      : 'tw:rounded-(--ui-radius-chip)',
    chipVariants[variant],
  ]
}

/** A chip that can be pressed, such as a filter or a menu trigger */
export const chipInteractiveClasses = [
  'tw:cursor-pointer tw:select-none tw:transition-colors',
  'tw:hover:not-data-disabled:brightness-95 tw:dark:hover:not-data-disabled:brightness-125',
  'tw:data-pressed:border-transparent tw:data-pressed:bg-(--ui-chip-color) tw:data-pressed:text-(--ui-chip-on-color)',
  'tw:data-disabled:cursor-not-allowed',
  'tw:data-pressed:hover:not-data-disabled:brightness-100 tw:data-pressed:hover:not-data-disabled:shadow-[inset_0_0_0_100vmax_rgb(0_0_0/0.06)]',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

/**
 * The hover of a filled chip that can be pressed, as of a pressed one:
 * brightness changes the text as well and can take its contrast away, so the
 * fill is darkened under the text instead
 */
export const chipFilledHoverClasses =
  'tw:hover:not-data-disabled:brightness-100! tw:hover:not-data-disabled:shadow-[inset_0_0_0_100vmax_rgb(0_0_0/0.06)]'

const chipGroupKey: InjectionKey<true> = Symbol('ui-chip-group')

export function provideChipGroup() {
  provide(chipGroupKey, true)
}

export function useInChipGroup(): boolean {
  return inject(chipGroupKey, false)
}
