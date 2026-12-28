export type UiProgressColor =
  | 'primary'
  | 'secondary'
  | 'error'
  | 'warning'
  | 'success'
  | 'info'

export function progressColorStyle(color: UiProgressColor | undefined) {
  return {
    '--ui-progress-color': color ? `var(--ui-${color})` : 'currentColor',
  }
}

export function progressPercent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return null
  }
  return Math.min(100, Math.max(0, value))
}
