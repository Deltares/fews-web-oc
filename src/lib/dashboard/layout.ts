/**
 * Whether a style sheet has left the panels of a dashboard on top of each
 * other: a grid without areas, in which two panels start at the same place.
 * Panels that are placed in another way are apart. Panels without a size are
 * hidden, and an enlarged panel lies over the grid, so those do not count.
 */
export function hasPanelsOnOneAnother(container: HTMLElement): boolean {
  const { display, gridTemplateAreas } = getComputedStyle(container)
  if (!display.endsWith('grid') || gridTemplateAreas !== 'none') return false
  // Not laid out, so there is nothing to tell
  if (container.getBoundingClientRect().width === 0) return false
  const panels = container.querySelectorAll(
    ':scope > .dashboard-panel:not(.dashboard-panel--enlarged)',
  )
  const places = [...panels]
    .map((panel) => panel.getBoundingClientRect())
    .filter(({ width, height }) => width > 0 && height > 0)
    .map(({ x, y }) => `${x},${y}`)
  return new Set(places).size < places.length
}
