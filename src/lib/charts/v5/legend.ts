import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import { getMatchingIndexedString } from '@/lib/charts/tags'
import { groupSeriesNames } from '@/lib/series/seriesNameGroups'
import type { LegendLevel } from './thresholds'

export interface LegendItem {
  id: string
  /** The name of the series as in the table */
  name: string
  /** What tells it apart below the title of the legend; else the name */
  shortName: string
  unit: string
  symbol: LegendEntry['symbol']
  hidden: boolean
  interactive: boolean
  /** The run of the series */
  runText?: string
  /** The marks and layers that the item is for */
  markIds: string[]
  /** The lines of the entry for the thresholds, from high to low */
  levels?: LegendLevel[]
  /** The group of these thresholds, when the entry does not have its name */
  levelsHeading?: string
}

export interface ChartLegendModel {
  /** What all names start with, with the unit; undefined without that */
  title?: string
  items: LegendItem[]
}

/** A mark without a label gets its id, which is not a name for the user */
export function isNamedEntry(entry: LegendEntry): boolean {
  return !!entry.label.trim() && entry.label !== entry.id
}

/** Of one series that is drawn in parts, e.g. as a line with a light area */
const isOneSeries = ({ symbol, children }: LegendEntry) =>
  children.length === 0 || symbol.type === 'composite'

export function getLegendSymbol(entry: LegendEntry): LegendEntry['symbol'] {
  const child = isOneSeries(entry) ? undefined : entry.children[0]
  return child ? getLegendSymbol(child) : entry.symbol
}

/** The color of a line, as it is drawn: it can differ from the configured one */
export function getSymbolColor(symbol: LegendEntry['symbol']) {
  const parts = symbol.type === 'composite' ? symbol.parts : [symbol]
  return parts.flatMap((part) =>
    part.type === 'line' && part.stroke ? [part.stroke] : [],
  )[0]
}

/** The entries of the marks behind an entry; marks of one name are one entry */
export function getMarkEntries(entry: LegendEntry): LegendEntry[] {
  return isOneSeries(entry) ? [entry] : entry.children.flatMap(getMarkEntries)
}

/** The place of the first series of an entry, from the "index:id" of its marks */
const getFirstIndex = (entry: LegendEntry) =>
  Math.min(...getMarkEntries(entry).map(({ id }) => Number.parseInt(id, 10)))

/**
 * In the order of the display. Bars with a long step are drawn first, as they
 * are behind the others, and light ones last.
 */
export const sortEntries = (entries: readonly LegendEntry[]) =>
  entries.toSorted((a, b) => getFirstIndex(a) - getFirstIndex(b) || 0)

/** The unit when all marks have the same one */
function getSharedUnit(ids: string[], getUnit: (markId: string) => string) {
  const [unit = '', ...others] = new Set(ids.map(getUnit))
  return others.length > 0 ? '' : unit
}

export function getChartLegend(
  entries: readonly LegendEntry[],
  getUnit: (markId: string) => string,
  forecastLegend?: string,
): ChartLegendModel {
  const items = sortEntries(entries.filter(isNamedEntry)).map((entry) => {
    const markIds = getMarkEntries(entry).map(({ id }) => id)
    return {
      id: entry.id,
      name: entry.label,
      shortName: entry.label,
      unit: getSharedUnit(markIds, getUnit),
      symbol: getLegendSymbol(entry),
      hidden: entry.visibility === 'hidden',
      interactive: !entry.disabled,
      runText: getMatchingIndexedString(entry.label, forecastLegend),
      markIds,
    }
  })

  // A title that is wrong for some of the series is no title
  const { groups, names } = groupSeriesNames(items)
  const title = groups.length === 1 ? groups[0].label : undefined
  if (title === undefined) return { items }
  return {
    title,
    items: items.map((item, index) => ({
      ...item,
      shortName: names[index].shortName,
    })),
  }
}

const MAX_TAIL_LENGTH = 24
const RUN_SEPARATOR = ' · '

/**
 * Splits a name in a part that can be cut off and an end that stays visible,
 * as the end tells a forecast from a hindcast. A remark or unit in brackets
 * belongs to the word before it.
 */
export function splitName(name: string): { start: string; end: string } {
  // The run of a series, as only that tells it from the other run
  const run = name.lastIndexOf(RUN_SEPARATOR)
  if (run > 0 && /T0 |\d:\d\d/.test(name.slice(run)))
    return { start: name.slice(0, run), end: name.slice(run + 1) }
  const words = name.trim().split(/\s+/)
  let index = words.length - 1
  while (index > 0 && /^[[(].*[\])]$/.test(words[index])) index--
  const end = words.slice(index).join(' ')
  if (index <= 0 || end.length > MAX_TAIL_LENGTH)
    return { start: name, end: '' }
  return { start: words.slice(0, index).join(' '), end }
}

/** "Discharge · T0 25 Dec, 09:00", of which `splitName` keeps the run */
export const addRunToName = (name: string, run: string) =>
  `${name}${RUN_SEPARATOR}${run}`

/** The pixels of the chart for each character of a unit in an entry */
const WIDTH_PER_UNIT_CHARACTER = 40

/** A long unit in a narrow chart is cut off, so the value and the name stay */
export function shortenUnit(unit: string, chartWidth: number): string {
  const length = Math.max(6, Math.floor(chartWidth / WIDTH_PER_UNIT_CHARACTER))
  return unit.length > length ? `${unit.slice(0, length - 1).trim()}…` : unit
}

export interface FitOptions {
  /** The width of the button for the other entries */
  moreWidth: number
  gap: number
  available: number
  maxRows: number
  /** The button is there also when all entries fit */
  alwaysMore?: boolean
  /** Per entry: a shortened one does not get narrower than this */
  minWidths?: number[]
}

/** The rows that entries of these widths take, one after the other */
export function countRows(
  widths: number[],
  { gap, available }: Pick<FitOptions, 'gap' | 'available'>,
) {
  let rows = 1
  let used = 0
  for (const width of widths) {
    if (used > 0 && used + gap + width > available) {
      rows++
      used = width
    } else {
      used += (used > 0 ? gap : 0) + width
    }
  }
  return rows
}

export interface WiderOptions extends Pick<FitOptions, 'gap' | 'available'> {
  /** What the entries take without being wider */
  rows: number
  moreWidth?: number
}

export interface FittingEntries {
  /** The number of entries that are shown */
  count: number
  /** The last entries that are shown after those */
  pinned: number
  /** The width of the entries that do not fit in a row as they are */
  maxWidth: number
}

/** The parts of a row that a name longer than the row can get */
const LONG_NAME_SIZES = [1, 0.75, 0.5]

/**
 * How many entries are shown: whole ones, followed by the button if needed.
 * Only one that is wider than a row is shortened, and no more than needed to
 * show the most entries. The `pinned` last ones stay when others do not fit,
 * as long as there is room for another entry too.
 */
export function fitEntries(
  widths: number[],
  { pinned = 0, ...options }: FitOptions & { pinned?: number },
): FittingEntries {
  const all = fitBeforePinned(widths, 0, options)
  if (all.count === widths.length) return all
  // Without other entries these are as any other
  const most = pinned < widths.length ? pinned : 0
  for (let count = most; count > 0; count--) {
    const isTooWide = widths
      .slice(-count)
      .some((width) => width > options.available)
    if (isTooWide) continue
    const fitting = fitBeforePinned(widths, count, options)
    if (fitting.count > 0) return fitting
  }
  return { ...all, count: Math.max(all.count, Math.min(1, widths.length)) }
}

function fitBeforePinned(
  widths: number[],
  pinned: number,
  options: FitOptions,
): FittingEntries {
  const { moreWidth, gap, available, maxRows, alwaysMore, minWidths } = options
  const length = widths.length - pinned
  const pinnedWidths = widths.slice(length)
  // One is always shown, next to the button
  const besideMore = Math.max(0, available - moreWidth - gap)
  const countFor = (maxWidth: number) => {
    const sizes = widths
      .slice(0, length)
      .map((width, index) =>
        width > available
          ? Math.min(width, Math.max(maxWidth, minWidths?.[index] ?? 0))
          : width,
      )
    const fits = (count: number, more: boolean) =>
      countRows(
        [
          ...sizes.slice(0, count),
          ...pinnedWidths,
          ...(more ? [moreWidth] : []),
        ],
        options,
      ) <= maxRows
    if (fits(length, !!alwaysMore)) return length
    let count = length - 1
    while (count > 0 && !fits(count, true)) count--
    return Math.max(0, count)
  }

  let best: FittingEntries = { count: 0, pinned, maxWidth: besideMore }
  const sizes = LONG_NAME_SIZES.map((size) => Math.floor(size * available))
  for (const maxWidth of [...sizes, besideMore].sort((a, b) => b - a)) {
    const count = countFor(maxWidth)
    if (count > best.count) best = { count, pinned, maxWidth }
  }
  return best
}

/**
 * Which entries can be as wide as in `wider` without more than `rows`: from the
 * first one on, each that still has room next to the others. All of these are
 * shown, followed by the button when `moreWidth` is there.
 */
export function fitWider(
  widths: number[],
  wider: (number | undefined)[],
  { rows, moreWidth, gap, available }: WiderOptions,
): boolean[] {
  const more = moreWidth === undefined ? [] : [moreWidth]
  const sizes = [...widths]
  return wider.map((width, index) => {
    if (width === undefined || width > available) return false
    const before = sizes[index]
    sizes[index] = width
    if (countRows([...sizes, ...more], { gap, available }) <= rows) return true
    sizes[index] = before
    return false
  })
}

/** The first words of a name that fit with an ellipsis; undefined without any */
export function shortenAtWord(
  name: string,
  room: number,
  measure: (text: string) => number,
): string | undefined {
  const words = name.split(' ')
  for (let count = words.length - 1; count > 0; count--) {
    const text = words.slice(0, count).join(' ')
    if (measure(`${text}…`) <= room) return text
  }
  return undefined
}

const ROW_HEIGHTS = { compact: 24, comfortable: 32, touch: 32 }
/** The padding and the border of the list */
const LIST_EDGES = 6

/** The height of a legend on the plot: a list with a title and a button */
export function getOverlayLegendHeight(
  { title, items }: ChartLegendModel,
  density: keyof typeof ROW_HEIGHTS,
): number {
  const titleRows = title === undefined ? 0 : 1
  // The button for the list with the levels of the thresholds
  const buttonRows = items.some((item) => item.levels) ? 1 : 0
  const rows = items.length + titleRows + buttonRows
  return rows * ROW_HEIGHTS[density] + LIST_EDGES
}
