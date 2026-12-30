import type { CSSProperties } from 'vue'

/** From this width of the dashboard, the `md` breakpoint, it keeps its grid */
export const COLUMN_BELOW_PX = 768
/** A narrower panel is too narrow to read a chart or a map in */
const MIN_PANEL_WIDTH_PX = 320
/**
 * In a low window that is used with a finger. The buttons of a panel take
 * 57 px there, the line with the run 46 and the title of a chart with its
 * legend 36 to 96: below this nothing is left for its plot, and of a map less
 * than its key and its buttons need. Two rows of panels are always lower than
 * this in such a window, 180 px at most, and a single row is mostly higher.
 */
const MIN_PANEL_HEIGHT_IN_GRID_PX = 200
/**
 * After a small change of the height, such as by the bars of the browser, a
 * grid stays as it is, until a panel is so much too low
 */
const MIN_PANEL_HEIGHT_IN_KEPT_GRID_PX = 160
/**
 * What a report counts for below its toolbar, in a row with the height of its
 * content. That is not known before it is loaded, and the layout must not
 * change by it: a line of text is 44 px, a heading with a line 130.
 */
export const REPORT_IN_GRID_PX = 100
/** Only its borders: the height comes from content that is not known */
const EMPTY_PANEL_PX = 4
/**
 * A panel that nearly has the width of the dashboard would not get wider in
 * a column, as in the phone rules of an organisation at 320 px. The same for
 * the height: a single row that fills the dashboard
 */
const FULL_SHARE = 0.8
/** A panel without a picture that is so much lower than the highest one */
const LOW_ON_PURPOSE_SHARE = 1 / 3
/** With so little out of view, such as by a padding, all can still be read */
const CUT_OFF_PX = 16

/** The gap between the panels of the column */
const GAP_PX = 4
/** What the next panel shows at the bottom, so that one sees there is more */
const PIECE_PX = 48
/** The least that still says so, next to a whole chart */
const MIN_PIECE_PX = 16
/** The least height of a panel */
const MIN_PANEL_HEIGHT_PX = 240
/**
 * In a low area it can be this low for the piece of the next panel: without it
 * the time slider looks like the end of the dashboard. This goes before it.
 */
const MIN_PANEL_HEIGHT_IN_LOW_AREA_PX = MIN_PANEL_HEIGHT_IN_GRID_PX
/** A chart with a plot of 200 px, its axes and its legend */
export const COLUMN_CHART_PX = 272
/** The least that a chart draws in, with its axes */
const MIN_PLOT_PX = 160
/** Its title and its legend, on one row */
const LEGEND_PX = 36

/**
 * What a panel of the column has: a chart or a map, charts that say how much
 * they need, or a text with its own height
 */
export type ColumnContentKind = 'half' | 'charts' | 'text'

export interface ColumnContent {
  kind: ColumnContentKind
  /** What the panel needs in px, with its toolbar, once that is known */
  height?: number
  /** The toolbar and what else is around the content, in that height */
  rest?: number
  /** Of a chart: its title, its legend and such, which can take several rows */
  aroundPlot?: number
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
    ? Math.min(MIN_PANEL_WIDTH_PX, FULL_SHARE * width)
    : MIN_PANEL_WIDTH_PX
  return panelWidths.some((panel) => panel > 0 && panel < limit)
}

export interface GridPanel {
  /** In px; a panel that the style sheet hides has none */
  height: number
  /** Such as a chart or a map, of which nothing is left when it is low */
  hasPicture: boolean
}

/**
 * Whether a grid makes a panel too low for a finger in a low window, and a
 * column would help.
 *
 * A row of buttons, a title or a short status is low in any window, and says
 * nothing about the others. So a panel without a picture does not count when it
 * is less than a third as high as the highest one. When all are low they all
 * count, and a picture always does.
 *
 * @param height of the dashboard
 * @param isKept the grid was high enough, and the height has changed a little
 * @param grid how high all of it is, as with `isGridTooNarrow`
 */
export function isGridTooLow(
  height: number,
  panels: GridPanel[],
  grid?: { height: number; canScroll: boolean },
  isKept?: boolean,
): boolean {
  const gridHeight = grid?.height ?? height
  if (!grid?.canScroll && gridHeight > height + CUT_OFF_PX) return true
  const least = isKept
    ? MIN_PANEL_HEIGHT_IN_KEPT_GRID_PX
    : MIN_PANEL_HEIGHT_IN_GRID_PX
  const limit =
    gridHeight <= height ? Math.min(least, FULL_SHARE * height) : least
  const highest = Math.max(0, ...panels.map((panel) => panel.height))
  return panels.some(
    (panel) =>
      panel.height > EMPTY_PANEL_PX &&
      panel.height < limit &&
      (panel.hasPicture || panel.height >= LOW_ON_PURPOSE_SHARE * highest),
  )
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
 * - A whole chart is seen together with its toolbar and a piece of the next
 *   panel. In a low area these don't fit. The panel is higher then: below the
 *   toolbar one sees a whole chart, and that piece where it fits.
 * - A panel that is not shown has no height.
 */
export function getColumnHeights(
  contents: ColumnContent[],
  areaHeight: number,
): number[] {
  const half = (areaHeight - PIECE_PX) / 2 - GAP_PX
  const heights = contents.map((content) => {
    const { kind, height = 0, isHidden } = content
    if (isHidden) return 0
    const { least, most } = getLimits(content, areaHeight)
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

function getChartHeight(rest: number, aroundPlot: number, areaHeight: number) {
  const least = Math.min(aroundPlot + MIN_PLOT_PX, COLUMN_CHART_PX)
  const room = areaHeight - PIECE_PX
  const fits = rest + least + GAP_PX + MIN_PIECE_PX <= areaHeight
  return clamp(fits ? room - rest : room, least, COLUMN_CHART_PX)
}

function getLimits(
  { kind, rest, aroundPlot = LEGEND_PX }: ColumnContent,
  areaHeight: number,
) {
  const room = areaHeight - PIECE_PX
  const panel = clamp(
    room,
    MIN_PANEL_HEIGHT_IN_LOW_AREA_PX,
    MIN_PANEL_HEIGHT_PX,
  )
  const chart =
    kind === 'charts' && rest !== undefined
      ? rest + getChartHeight(rest, aroundPlot, areaHeight)
      : 0
  const least = Math.max(panel, chart)
  return { least, most: Math.max(least, room) }
}

/** Shows a piece of the next panel, or cuts this one off if it can't be lower */
function moveEnd(
  content: ColumnContent,
  height: number,
  bottom: number,
  areaHeight: number,
): number {
  const lower = height - (bottom - (areaHeight - PIECE_PX))
  const { least, most } = getLimits(content, areaHeight)
  const needed = content.kind === 'charts' ? (content.height ?? 0) : 0
  if (lower >= Math.max(least, needed)) return lower
  const higher = height + areaHeight + PIECE_PX - bottom
  return Math.min(higher, most)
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
