import { inject, provide, type InjectionKey } from 'vue'

/** Colour tokens of chips and badges; `neutral` is the text colour */
export type UiTokenColor =
  'neutral' | 'primary' | 'secondary' | 'error' | 'warning' | 'success' | 'info'

const tokenColors: readonly string[] = [
  'neutral',
  'primary',
  'secondary',
  'error',
  'warning',
  'success',
  'info',
]

/**
 * --ui-chip-color and --ui-chip-on-color (the text on it) for a token, or
 * for any CSS colour (`#e91e63`, `rgb(…)`), with white text on it.
 */
export function chipColorStyle(color: UiTokenColor | (string & {})) {
  if (color === 'neutral') {
    return {
      '--ui-chip-color': 'var(--ui-on-surface)',
      '--ui-chip-on-color': 'var(--ui-surface)',
    }
  }
  if (tokenColors.includes(color)) {
    return {
      '--ui-chip-color': `var(--ui-${color})`,
      '--ui-chip-on-color': `var(--ui-on-${color})`,
    }
  }
  return { '--ui-chip-color': color, '--ui-chip-on-color': '#ffffff' }
}

const chipGroupKey: InjectionKey<true> = Symbol('ui-chip-group')

export function provideChipGroup() {
  provide(chipGroupKey, true)
}

export function useInChipGroup(): boolean {
  return inject(chipGroupKey, false)
}
