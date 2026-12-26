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
  /** The period and the unit, which are always whole */
  details: string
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
  return { quantity, details: [period, unit].filter(Boolean).join(' · ') }
}

export function headingText({ quantity, details }: LegendHeading): string {
  return [quantity, details].filter(Boolean).join(' · ')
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

function isNoData(label: string | undefined): boolean {
  return /no[ -]?data|missing/i.test(label ?? '')
}

/**
 * Whether the labels name other values than the colours are at, such as
 * "100" in mm/hr at 25 mm in 15 minutes. Judged by the highest class, which
 * names its limit in every list of numbers.
 */
export function hasOtherLabelScale(colourMap: ColourMap): boolean {
  const top = getTopEntry(colourMap)
  const numbers = top?.label?.match(/-?\d+(?:[.,]\d+)?(?:e[-+]?\d+)?/gi)
  if (!top || !numbers) return false
  const tolerance = Math.abs(top.lowerValue) * 0.01 + 1e-9
  return !numbers
    .flatMap((text) => [text.replace(',', '.'), text.replace(',', '')])
    .some((text) => Math.abs(Number(text) - top.lowerValue) <= tolerance)
}

/** The highest class of the scale; a class for no data is not one of it */
function getTopEntry(colourMap: ColourMap): ColourMap[number] | undefined {
  return colourMap.reduce<ColourMap[number] | undefined>(
    (top, entry) =>
      !isNoData(entry.label) && (!top || entry.lowerValue > top.lowerValue)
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
  const values = colourMap
    .filter(({ label }) => !isNoData(label))
    .map(({ lowerValue }) => lowerValue)
  const swatches: LegendSwatch[] = []
  const add = (color: string | undefined, label: string) => {
    if (color && visibleColour(color)) swatches.push({ color, label })
  }
  // Only the list itself can say that a colour means no data: white for 0 and
  // for no data reads as dry
  if (!colourMap.some(({ label }) => isNoData(label))) {
    add(colours.missingValueColor, t('wms.noDataColour'))
  }
  const outside: [string | undefined, string, number][] = [
    [colours.belowRangeColor, 'wms.belowRange', Math.min(...values)],
    [colours.aboveRangeColor, 'wms.aboveRange', Math.max(...values)],
  ]
  for (const [color, key, value] of outside) {
    if (values.length && !listed.has(visibleColour(color))) {
      add(color, t(key, { value }))
    }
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
