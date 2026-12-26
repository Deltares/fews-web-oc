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
  const values = colourMap.map(({ lowerValue }) => lowerValue)
  const isMissingListed = colourMap.some(({ label }) =>
    /no[ -]?data|missing/i.test(label ?? ''),
  )
  const entries: [string | undefined, string | undefined][] = [
    [
      colours.missingValueColor,
      isMissingListed ? undefined : t('wms.noDataColour'),
    ],
    [
      colours.belowRangeColor,
      t('wms.belowRange', { value: Math.min(...values) }),
    ],
    [
      colours.aboveRangeColor,
      t('wms.aboveRange', { value: Math.max(...values) }),
    ],
  ]
  return entries.flatMap(([color, label]) => {
    const visible = visibleColour(color)
    if (!color || !label || !visible || listed.has(visible)) return []
    return [{ color, label }]
  })
}

/**
 * The top of the scale when the value is above it. Nothing for a scale of
 * named classes, where "above" has no meaning.
 */
export function getExceededTop(
  colourMap: ColourMap,
  value: number | null | undefined,
): number | undefined {
  const top = colourMap.reduce<ColourMap[number] | undefined>(
    (top, entry) => (!top || entry.lowerValue > top.lowerValue ? entry : top),
    undefined,
  )
  if (!top || value === null || value === undefined) return undefined
  if (!/\d/.test(top.label ?? '')) return undefined
  return value > top.lowerValue ? top.lowerValue : undefined
}
