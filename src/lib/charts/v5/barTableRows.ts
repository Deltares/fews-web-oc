import { getBarParts, type PlacedBars } from './barLayout'
import type { BarRowSources } from './barTooltip'

/** The rows of the table of a bar mark, and what each of them is of */
export interface BarTableRows extends BarRowSources {
  start: number[]
  y: number[]
}

const tables = new WeakMap<PlacedBars, BarTableRows>()

/**
 * The same object for the same bars. It is frozen, so `handles.use` only looks
 * whether it is another one, and not at each of its values.
 */
export function getBarTableRows(bars: PlacedBars): BarTableRows {
  const known = tables.get(bars)
  if (known) return known
  const { x, y } = bars.rows
  const parts = getBarParts(bars)
  const rows = Object.freeze({
    x: parts.map(({ end }) => end),
    start: parts.map(({ start }) => start),
    // The room beside a bar is a bar without a height
    y: parts.map(({ row, isBar }) => (isBar ? y[row] : 0)),
    values: parts.map(({ row }) => y[row]),
    times: parts.map(({ row }) => x[row]),
  })
  tables.set(bars, rows)
  return rows
}
