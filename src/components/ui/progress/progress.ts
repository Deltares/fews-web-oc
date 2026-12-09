/** Colours of progress indicators, as the icon colour tokens */
export type UiProgressColor =
  'primary' | 'secondary' | 'error' | 'warning' | 'success' | 'info'

/**
 * The colour as --ui-progress-color; without one it is currentColor, so a
 * spinner in a button has the colour of its text.
 */
export function progressColorStyle(color: UiProgressColor | undefined) {
  return {
    '--ui-progress-color': color ? `var(--ui-${color})` : 'currentColor',
  }
}

/** Where `value` sits between 0 and 100, or null while indeterminate */
export function progressPercent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return null
  }
  return Math.min(100, Math.max(0, value))
}
