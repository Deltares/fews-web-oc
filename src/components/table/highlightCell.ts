const duration = 1800

/**
 * Points out a cell of the table for a moment, once its row is drawn: a
 * frame inside the cell that fades. A colour that fades is no motion, so it
 * also shows with reduced motion. Returns a function that stops it.
 */
export function highlightCell(
  scroller: HTMLElement,
  rowIndex: number,
  columnId: string,
  frames = 10,
): () => void {
  let animation: Animation | undefined
  let frame = requestAnimationFrame(function find() {
    const cell = scroller.querySelector(
      `tr[data-index="${rowIndex}"] > td[data-column-id="${CSS.escape(columnId)}"]`,
    )
    if (cell) {
      const shown = 'inset 0 0 0 2px var(--ui-brand)'
      animation = cell.animate(
        [
          { boxShadow: shown },
          { boxShadow: shown, offset: 0.6 },
          { boxShadow: 'inset 0 0 0 2px transparent' },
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
