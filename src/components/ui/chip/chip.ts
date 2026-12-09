import { inject, provide, type InjectionKey } from 'vue'

export type UiTokenColor =
  'neutral' | 'primary' | 'secondary' | 'error' | 'warning' | 'success' | 'info'

const tokenColors: ReadonlySet<string> = new Set([
  'neutral',
  'primary',
  'secondary',
  'error',
  'warning',
  'success',
  'info',
])

// A colour that isn't a token gets white text: pick a dark enough one.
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
  return { '--ui-chip-color': color, '--ui-chip-on-color': '#ffffff' }
}

const chipGroupKey: InjectionKey<true> = Symbol('ui-chip-group')

export function provideChipGroup() {
  provide(chipGroupKey, true)
}

export function useInChipGroup(): boolean {
  return inject(chipGroupKey, false)
}
