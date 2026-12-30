const duration = 1500

/**
 * Points out a row of a UiVirtualList or UiTable for a moment, once it renders. A colour
 * that fades is no motion, so it also shows with reduced motion. Returns a
 * function that stops it.
 */
export function highlightRow(
  scroller: HTMLElement,
  index: number,
  frames = 10,
): () => void {
  let animation: Animation | undefined
  let frame = requestAnimationFrame(function find() {
    // Not a row of a table within a row, which has indexes of its own
    const row = scroller.querySelector(
      `:scope > * > [data-index="${index}"], :scope > table > tbody > [data-index="${index}"]`,
    )
    if (row) {
      animation = row.animate(
        [
          { backgroundColor: 'var(--ui-active)' },
          { backgroundColor: 'var(--ui-active)', offset: 0.4 },
          { backgroundColor: 'transparent' },
        ],
        { duration, easing: 'ease-out' },
      )
    } else if (--frames > 0) {
      frame = requestAnimationFrame(find)
    }
  })
  return () => {
    cancelAnimationFrame(frame)
    animation?.cancel()
  }
}
