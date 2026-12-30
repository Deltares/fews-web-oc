import type { CSSProperties } from 'vue'

/** From this width of the dashboard, the `md` breakpoint, it keeps its grid */
export const COLUMN_BELOW_PX = 768
/** A narrower panel is too narrow to read a chart or a map in */
const MIN_PANEL_WIDTH_PX = 320
/**
 * A panel that nearly has the width of the dashboard would not get wider in
 * a column, as in the phone rules of an organisation at 320 px
 */
const FULL_WIDTH_SHARE = 0.8
/** With so little out of view, such as by a padding, all can still be read */
const CUT_OFF_PX = 16

/** The gap between the panels of the column */
const GAP_PX = 4
/** What the next panel shows at the bottom, so that one sees there is more */
const PIECE_PX = 48
/** The least height of a panel; it goes before the piece of the next panel */
const MIN_PANEL_HEIGHT_PX = 240

/**
 * What a panel of the column has: a chart or a map, charts that say how much
 * they need, or a text with its own height
 */
export type ColumnContentKind = 'half' | 'charts' | 'text'

export interface ColumnContent {
  kind: ColumnContentKind
  /** What the panel needs in px, with its toolbar, once that is known */
  height?: number
  /** The style sheet does not show it, so it takes no place */
  isHidden?: boolean
}

/**
 * Whether a grid makes a panel too narrow, and a column would help.
 *
 * @param width of the dashboard
 * @param panelWidths the widths of the panels in the grid; a panel that the
 * style sheet hides has none
 * @param grid how wide all of it is: with columns of a fixed width it can be
 * wider than the dashboard. Panels next to each other are cut off then, so
 * none of them has nearly the width of the dashboard for itself. Without a
 * scroll bar of its own the rest of them can't be reached at all.
 */
export function isGridTooNarrow(
  width: number,
  panelWidths: number[],
  grid?: { width: number; canScroll: boolean },
): boolean {
  if (width >= COLUMN_BELOW_PX) return false
  const gridWidth = grid?.width ?? width
  if (!grid?.canScroll && gridWidth > width + CUT_OFF_PX) return true
  const fits = gridWidth <= width
  const limit = fits
    ? Math.min(MIN_PANEL_WIDTH_PX, FULL_WIDTH_SHARE * width)
    : MIN_PANEL_WIDTH_PX
  return panelWidths.some((panel) => panel > 0 && panel < limit)
}

/**
 * The heights of the panels in the column.
 *
 * - A chart and a map take about half of the area: two of them and a piece of
 *   the next panel fit. When two of the least height do not leave that piece,
 *   they are so high that the second one is seen to go on.
 * - Charts get what they need and a text its own height.
 * - No panel is higher than the area without the piece of the next panel,
 *   but for the least height. What needs more scrolls in its panel.
 * - A panel that is not shown has no height.
 */
export function getColumnHeights(
  contents: ColumnContent[],
  areaHeight: number,
): number[] {
  const least = MIN_PANEL_HEIGHT_PX
  const most = Math.max(least, areaHeight - PIECE_PX)
  const half = (areaHeight - PIECE_PX) / 2 - GAP_PX
  const heights = contents.map(({ kind, height = 0, isHidden }) => {
    if (isHidden) return 0
    if (kind === 'text') return clamp(height, least, most)
    return clamp(Math.max(half, kind === 'charts' ? height : 0), least, most)
  })

  // A panel that ends just at the bottom looks like the end of the dashboard
  const last = heights.findLastIndex((height) => height > 0)
  let top = 0
  for (const [index, height] of heights.entries()) {
    if (index >= last || top >= areaHeight) break
    if (height === 0) continue
    const bottom = top + height
    if (bottom > areaHeight - PIECE_PX && bottom <= areaHeight + GAP_PX) {
      heights[index] = moveEnd(contents[index], height, bottom, areaHeight)
      break
    }
    top = bottom + GAP_PX
  }
  return heights.map(Math.round)
}

/** Shows a piece of the next panel, or cuts this one off if it can't be lower */
function moveEnd(
  { kind, height: needed = 0 }: ColumnContent,
  height: number,
  bottom: number,
  areaHeight: number,
): number {
  const lower = height - (bottom - (areaHeight - PIECE_PX))
  const least = kind === 'charts' ? needed : 0
  if (lower >= Math.max(MIN_PANEL_HEIGHT_PX, least)) return lower
  const higher = height + areaHeight + PIECE_PX - bottom
  return Math.min(higher, Math.max(MIN_PANEL_HEIGHT_PX, areaHeight - PIECE_PX))
}

function clamp(value: number, least: number, most: number): number {
  return Math.min(Math.max(value, least), most)
}

/** Where each panel of the column starts; one without a height has no gap */
export function getColumnTops(heights: number[]): number[] {
  let top = 0
  return heights.map((height) => {
    const start = top
    if (height > 0) top += height + GAP_PX
    return start
  })
}

/** A place in the column that stays the same when heights change */
export interface ColumnPlace {
  /** The panel at the top of the area */
  index: number
  /** How far it is scrolled, in px */
  offset: number
}

export function getColumnPlace(
  heights: number[],
  scrollTop: number,
): ColumnPlace {
  const tops = getColumnTops(heights)
  const index = Math.max(
    0,
    tops.findLastIndex((top, i) => heights[i] > 0 && top <= scrollTop),
  )
  return { index, offset: scrollTop - (tops[index] ?? 0) }
}

export function getScrollTop(heights: number[], place: ColumnPlace): number {
  const top = getColumnTops(heights)[place.index]
  if (top === undefined) return 0
  // Not past a panel that has become lower
  return top + Math.min(place.offset, heights[place.index])
}

/**
 * The column, as styles of the elements themselves: only those win from a
 * style sheet of the organisation with `!important`. In a flex box the areas,
 * columns and spans of its grid say nothing.
 */
export const columnStyle = important({
  display: 'flex',
  flexFlow: 'column nowrap',
  alignItems: 'stretch',
  justifyContent: 'flex-start',
  gap: `${GAP_PX}px`,
  width: '100%',
  minWidth: '0',
  maxWidth: 'none',
  height: '100%',
  minHeight: '0',
  maxHeight: 'none',
  overflowX: 'hidden',
  overflowY: 'auto',
  // The place is kept by `useDashboardColumn`
  overflowAnchor: 'none',
})

export function columnPanelStyle(height: number): CSSProperties {
  return important({
    order: '0',
    flex: `0 0 ${height}px`,
    alignSelf: 'stretch',
    width: 'auto',
    minWidth: '0',
    maxWidth: 'none',
    height: 'auto',
    minHeight: '0',
    maxHeight: 'none',
    aspectRatio: 'auto',
    margin: '0',
    position: 'relative',
    inset: 'auto',
    transform: 'none',
  })
}

function important(style: Record<string, string>): CSSProperties {
  return Object.fromEntries(
    Object.entries(style).map(([name, value]) => [name, `${value} !important`]),
  )
}
