import type { ColourMap } from '@deltares/fews-wms-requests'

type Translate = (key: string, named?: Record<string, unknown>) => string

const SHORT_UNITS: Record<string, string> = {
  minute: 'min',
  hour: 'h',
  day: 'd',
  week: 'wk',
}

/** "1 day" as "1 d"; a label of another form stays as it is */
export function shortPeriod(label: string): string {
  const [, amount, unit] = /^(\d+) (minute|hour|day|week)s?$/.exec(label) ?? []
  return unit ? `${amount} ${SHORT_UNITS[unit]}` : label
}

/** The aggregations that the legend names */
const AGGREGATION_KINDS: Partial<Record<string, 'sum' | 'average'>> = {
  Accumulation: 'sum',
  Average: 'average',
}

export interface LegendHeadingInput {
  quantity?: string
  unit?: string
  /** The aggregation that is on the map, if any */
  aggregation?: { type: string; label: string; startDate?: string }
}

export interface LegendHeading {
  /** What the colours are of; shortened when there is little room */
  quantity?: string
  period?: string
  /** Never cut off */
  unit?: string
}

/** "Precipitation · sum over 1 d · mm": only the parts that are known */
export function getLegendHeading(
  { quantity, unit, aggregation }: LegendHeadingInput,
  t: Translate,
): LegendHeading {
  let period: string | undefined
  const kind = AGGREGATION_KINDS[aggregation?.type ?? '']
  if (aggregation && kind) {
    if (aggregation.label !== 'to Display Time') {
      period = t(`wms.${kind}Over`, { period: shortPeriod(aggregation.label) })
    } else if (aggregation.startDate) {
      period = t(`wms.${kind}From`, { time: aggregation.startDate })
    }
  }
  return { quantity, period, unit }
}

export function headingText({ quantity, period, unit }: LegendHeading): string {
  return [quantity, period, unit].filter(Boolean).join(' · ')
}

export interface LegendSwatch {
  label: string
  color: string
}

export interface OutsideColours {
  missingValueColor?: string
  belowRangeColor?: string
  aboveRangeColor?: string
}

/** The colour without its opacity; undefined when nothing of it is visible */
function visibleColour(colour: string | undefined): string | undefined {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(colour ?? '')
  if (!match || match[2] === '00') return undefined
  return match[1].toLowerCase()
}

/** A class for no data, by its label or else by its value and colour */
function isNoData(
  { label, lowerValue, color }: ColourMap[number],
  missingValueColor?: string,
): boolean {
  if (/no[ -]?data|keine daten|missing/i.test(label ?? '')) return true
  const missing = visibleColour(missingValueColor)
  return lowerValue <= -999 && !!missing && visibleColour(color) === missing
}

/** The first number of a label; "1,000" can be read in two ways */
function firstNumbers(label: string): { value: number; step: number }[] {
  const text = label.replace(/\u2212/g, '-').replace(/(\d) (?=\d{3}\b)/g, '$1')
  const [first] = /-?(?:\d+(?:[.,]\d+)*|\.\d+)(?:e[-+]?\d+)?/i.exec(text) ?? []
  if (!first) return []
  return [first.replace(',', '.'), first.replace(/[.,](?=\d{3})/g, '')].map(
    (number) => ({
      value: Number(number),
      // A label can be rounded to the digits it shows
      step: 10 ** -(/\.(\d+)/.exec(number)?.[1].length ?? 0),
    }),
  )
}

/**
 * Whether the labels name other values than the colours are at, such as
 * "100" in mm/hr at 25 mm in 15 minutes. Judged by the highest class, which
 * names its limit first in every list of numbers.
 */
export function hasOtherLabelScale(colourMap: ColourMap): boolean {
  const top = getTopEntry(colourMap)
  const numbers = firstNumbers(top?.label ?? '')
  if (!top || !numbers.length) return false
  const margin = Math.abs(top.lowerValue) * 0.01 + 1e-9
  return !numbers.some(({ value, step }) => {
    const rounding = value === 0 ? 0 : Math.min(step / 2, Math.abs(value) / 4)
    return Math.abs(value - top.lowerValue) <= Math.max(margin, rounding)
  })
}

/** The highest class of the scale; a class for no data is not one of it */
function getTopEntry(colourMap: ColourMap): ColourMap[number] | undefined {
  return colourMap.reduce<ColourMap[number] | undefined>(
    (top, entry) =>
      !isNoData(entry) && (!top || entry.lowerValue > top.lowerValue)
        ? entry
        : top,
    undefined,
  )
}

/**
 * The colours of the picture that are not in the list of the legend: for no
 * data and for values outside the scale.
 */
export function getOutsideSwatches(
  colourMap: ColourMap,
  colours: OutsideColours,
  t: Translate,
): LegendSwatch[] {
  if (colourMap.length === 0) return []
  const listed = new Set(colourMap.map(({ color }) => visibleColour(color)))
  const hasNoData = colourMap.some((entry) =>
    isNoData(entry, colours.missingValueColor),
  )
  const values = colourMap
    .filter((entry) => !isNoData(entry, colours.missingValueColor))
    .map(({ lowerValue }) => lowerValue)
  const swatches: LegendSwatch[] = []
  const add = (color: string | undefined, label: string) => {
    if (color && visibleColour(color)) swatches.push({ color, label })
  }
  // Only the list itself can say that a colour means no data: white for 0 and
  // for no data reads as dry
  if (!hasNoData) add(colours.missingValueColor, t('wms.noDataColour'))
  if (!values.length) return swatches

  // A number of another scale than the labels would mislead
  const isOtherScale = hasOtherLabelScale(colourMap)
  const isClassList = colourMap.some((entry) => entry.colorSmoothing === false)
  // A last class such as ">= 100" is all that is above
  const isTopOpen =
    isClassList && /^\s*[>\u2265]/.test(getTopEntry(colourMap)?.label ?? '')

  if (!listed.has(visibleColour(colours.belowRangeColor))) {
    add(
      colours.belowRangeColor,
      isOtherScale
        ? t('wms.belowScale')
        : t('wms.belowRange', { value: Math.min(...values) }),
    )
  }
  if (!isTopOpen && !listed.has(visibleColour(colours.aboveRangeColor))) {
    add(
      colours.aboveRangeColor,
      isOtherScale
        ? t('wms.aboveScale')
        : t('wms.aboveRange', { value: Math.max(...values) }),
    )
  }
  return swatches
}

/**
 * The top of the scale when the value is above it. Nothing for a scale of
 * named classes, where "above" has no meaning.
 */
export function getExceededTop(
  colourMap: ColourMap,
  value: number | null | undefined,
): number | undefined {
  const top = getTopEntry(colourMap)
  if (!top || value === null || value === undefined) return undefined
  if (!/\d/.test(top.label ?? '') || hasOtherLabelScale(colourMap)) {
    return undefined
  }
  return value > top.lowerValue ? top.lowerValue : undefined
}

/**
 * Where a value is on a bar with evenly spaced values, from 0 to 1. Outside
 * the scale it is at the end of the bar.
 */
export function getBarPosition(
  values: number[],
  value: number,
): number | undefined {
  const last = values.length - 1
  if (last < 1 || values[last] <= values[0]) return undefined
  if (value <= values[0]) return 0
  if (value >= values[last]) return 1
  const above = values.findIndex((limit) => limit > value)
  const [from, to] = [values[above - 1], values[above]]
  return (above - 1 + (value - from) / (to - from)) / last
}

/** The class of a value in a list; none below the lowest one */
export function findClass(
  colourMap: ColourMap,
  value: number | undefined,
): ColourMap[number] | undefined {
  if (value === undefined) return undefined
  return getTopEntry(colourMap.filter(({ lowerValue }) => lowerValue <= value))
}
