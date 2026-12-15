export interface RowRange {
  start: number
  end: number
}

export function visibleRows(
  scrollTop: number,
  height: number,
  count: number,
  rowHeight: number,
  overscan = 4,
): RowRange {
  if (count <= 0 || rowHeight <= 0) return { start: 0, end: 0 }
  const maxScroll = Math.max(0, count * rowHeight - height)
  const clampedScroll = Math.min(Math.max(0, scrollTop), maxScroll)
  const start = Math.max(0, Math.floor(clampedScroll / rowHeight) - overscan)
  const end = Math.min(
    count,
    Math.ceil((clampedScroll + height) / rowHeight) + overscan,
  )
  return { start: Math.min(start, end), end }
}

export function resolveItemHeight(
  el: HTMLElement | null,
  explicit?: number,
  fallback = 32,
): number {
  if (explicit && explicit > 0) return explicit
  if (!el || typeof getComputedStyle === 'undefined') return fallback
  const raw = getComputedStyle(el).getPropertyValue('--ui-item-height').trim()
  const parsed = Number.parseFloat(raw)
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback
  if (raw.endsWith('rem')) {
    const rootSize =
      Number.parseFloat(getComputedStyle(document.documentElement).fontSize) ||
      16
    return parsed * rootSize
  }
  if (raw.endsWith('em')) {
    const fontSize = Number.parseFloat(getComputedStyle(el).fontSize) || 16
    return parsed * fontSize
  }
  return parsed
}

export function scrollForRow(
  index: number,
  scrollTop: number,
  height: number,
  rowHeight: number,
): number {
  const top = index * rowHeight
  if (top < scrollTop) return top
  if (top + rowHeight > scrollTop + height) return top + rowHeight - height
  return scrollTop
}
