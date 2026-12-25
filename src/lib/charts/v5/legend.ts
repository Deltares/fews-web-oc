import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import { getMatchingIndexedString } from '@/lib/charts/tags'
import { groupSeriesNames } from '@/lib/series/seriesNameGroups'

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

export function getLegendSymbol(entry: LegendEntry): LegendEntry['symbol'] {
  const child = entry.children[0]
  return child ? getLegendSymbol(child) : entry.symbol
}

function getMarkIds(entry: LegendEntry): string[] {
  return entry.children.length > 0
    ? entry.children.flatMap(getMarkIds)
    : [entry.id]
}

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
  // A mark without a label gets its id, which is not a name for the user
  const items = entries
    .filter((entry) => entry.label.trim() && entry.label !== entry.id)
    .map((entry) => {
      const markIds = getMarkIds(entry)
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

/**
 * Splits a name in a part that can be cut off and an end that stays visible,
 * as the end tells a forecast from a hindcast. A remark or unit in brackets
 * belongs to the word before it.
 */
export function splitName(name: string): { start: string; end: string } {
  const words = name.trim().split(/\s+/)
  let index = words.length - 1
  while (index > 0 && /^[[(].*[\])]$/.test(words[index])) index--
  const end = words.slice(index).join(' ')
  if (index <= 0 || end.length > MAX_TAIL_LENGTH)
    return { start: name, end: '' }
  return { start: words.slice(0, index).join(' '), end }
}

export interface FitOptions {
  /** The width of the button for the other entries */
  moreWidth: number
  gap: number
  available: number
  maxRows: number
  /** The button is there also when all entries fit */
  alwaysMore?: boolean
}

function countRows(widths: number[], gap: number, available: number) {
  let rows = 1
  let used = 0
  for (const width of widths) {
    // Wider than a row is shown shortened
    const size = Math.min(width, available)
    // Widths are rounded by the browser
    if (used > 0 && used + gap + size > available + 0.5) {
      rows++
      used = size
    } else {
      used += (used > 0 ? gap : 0) + size
    }
  }
  return rows
}

/** How many entries are shown: whole ones, followed by the button if needed */
export function countFittingEntries(
  widths: number[],
  { moreWidth, gap, available, maxRows, alwaysMore }: FitOptions,
): number {
  const fits = (count: number, more: boolean) =>
    countRows(
      [...widths.slice(0, count), ...(more ? [moreWidth] : [])],
      gap,
      available,
    ) <= maxRows

  if (fits(widths.length, !!alwaysMore)) return widths.length
  let count = widths.length - 1
  while (count > 1 && !fits(count, true)) count--
  // One is always shown, if need be shortened
  return Math.max(count, 1)
}

const ROW_HEIGHTS = { compact: 24, comfortable: 32, touch: 32 }

/** The height of a legend on the plot: a list with a title */
export function getOverlayLegendHeight(
  { title, items }: ChartLegendModel,
  density: keyof typeof ROW_HEIGHTS,
): number {
  return (items.length + (title === undefined ? 0 : 1)) * ROW_HEIGHTS[density]
}
