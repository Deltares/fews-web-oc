import type {
  TimeSeriesGridActionsFilter,
  TimeSeriesResponse,
} from '@deltares/fews-pi-requests'
import bbox from '@turf/bbox'
import circle from '@turf/circle'
import { toMercator } from '@turf/projection'
import { isEqual } from 'lodash-es'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import { getRelativeStartDateForLabel } from '@/lib/aggregation'
import { convertFewsPiDateTimeToJsDate } from '@/lib/date'

export interface GridPoint {
  lng: number
  lat: number
}

/** Where FEWS looks for the cell of a point, in the metres of the map */
export function getPointArea({ lng, lat }: GridPoint) {
  const [x, y] = toMercator([lng, lat])
  const area = bbox(circle([lng, lat], 10, { steps: 4, units: 'kilometers' }))
  return {
    x,
    y,
    bbox: [...toMercator(area.slice(0, 2)), ...toMercator(area.slice(2, 4))],
  }
}

/**
 * What the number is: the value of the time step, also while the map shows
 * something else, or the sum that the map shows
 */
export type PointValueKind = 'step' | 'stepOnly' | 'sum'

/** What a value is of */
export interface PointPeriod {
  kind: PointValueKind
  time: Date
  /** The sum is of the steps after this time */
  start?: Date
  /** The sum starts with the run, and not a fixed period before its end */
  isFromRun?: boolean
}

export interface PointQuery extends PointPeriod {
  /** As that of the chart of a point */
  filter: Omit<TimeSeriesGridActionsFilter, 'documentFormat'>
}

export interface PictureInfo {
  /** Of the layer, in their order */
  times: Date[]
  aggregationType?: string
  runStart?: Date
  /** Another one when the layer has newer data */
  dataVersion?: string
  hasElevation: boolean
}

/** FEWS draws the last step up to the time, but none after the end */
function getStepTime(time: Date | undefined, times: Date[]): Date | undefined {
  const last = times.at(-1)
  if (!time || !last || time > last) return undefined
  return times.findLast((step) => step <= time)
}

/** Asks for what the picture shows at a point; undefined when that is nothing */
export function getPointQuery(
  picture: AnimatedRasterLayerOptions,
  point: GridPoint,
  { times, aggregationType, runStart, hasElevation }: PictureInfo,
): PointQuery | undefined {
  const time = getStepTime(picture.time, times)
  if (!time) return undefined

  const label = picture.aggregationLabel
  const isFromRun = label === 'to Display Time'
  let start: Date | undefined
  // How long FEWS makes a month or a year is not known
  const isCalendar = /month|year/i.test(label ?? '')
  if (label && aggregationType === 'Accumulation' && !isCalendar) {
    start = isFromRun ? runStart : getRelativeStartDateForLabel(label, time)
    if (start && start >= time) start = undefined
  }
  let kind: PointValueKind = 'step'
  if (label) kind = start ? 'sum' : 'stepOnly'

  return {
    kind,
    time,
    start,
    isFromRun,
    filter: {
      layers: picture.name,
      ...getPointArea(point),
      startTime: (start ?? time).toISOString(),
      endTime: time.toISOString(),
      useDisplayUnits: picture.useDisplayUnits,
      taskRunId: picture.taskRunId,
      // FEWS takes one of its own choice when it is not named
      ensembleId: picture.ensembleSelection?.ensembleId,
      ensembleMemberId: picture.ensembleSelection?.ensembleMemberId,
      elevation: hasElevation ? (picture.elevation ?? undefined) : undefined,
    },
  }
}

export type PointResult =
  | {
      status: 'value'
      value: number
      unit?: string
      kind: PointValueKind
      /** Of a sum: the steps with a value, and those of the whole period */
      steps?: { found: number; expected: number }
    }
  /** The kind only of a sum whose steps are all without a value */
  | { status: 'none'; kind?: 'sum' }
  /** FEWS does not say which of its series is on the map */
  | { status: 'several' }

const STEP_UNITS: Record<string, number> = {
  second: 1000,
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
  week: 604_800_000,
}

type Series = NonNullable<TimeSeriesResponse['timeSeries']>[number]

function getStepSize(series: Series): number | undefined {
  const step = series.header?.timeStep
  if (!step || !('unit' in step)) return undefined
  const size = (STEP_UNITS[step.unit] ?? 0) * Number(step.multiplier ?? 1)
  return size > 0 ? size : undefined
}

/** Per area or volume: "/m2" or "/ha" at the end, "m-2" or "l-1" anywhere */
const PER_AREA = [
  /(?:\/|\bper) ?(?:[kcd]?m ?\^?[23²³]|ha|l)$/i,
  /\b[kcd]?m ?\^?(?:[-−][23]|⁻[²³])/gi,
  /\b(?:ha|l) ?\^?(?:[-−]1|⁻¹)/gi,
]

/** A flow without a division in its unit */
const FLOW = /^(?:cumecs?|cusecs?|cms|cfs)$/i
/** A power, as W or kW; not an energy, as Wh or "W h" */
const POWER = /^[kmgt]?w(?:atts?)?\b(?![ .·*]*[hs]\b)/i

/**
 * A flow, a power or a unit with another division, such as mm/h, "mm per hour"
 * or mm h-1: adding up the steps of a rate is no sum. An amount per area, as
 * kg/m2, is one.
 */
function isRate(unit = ''): boolean {
  const rest = PER_AREA.reduce(
    (text, part) => text.replace(part, ''),
    unit.trim(),
  )
  return [FLOW, POWER, /[/⁻]|\bper\b|[a-z] ?\^?[-−]\d/i].some((rate) =>
    rate.test(rest.trim()),
  )
}

/** How many steps the period has; undefined when they do not fill it */
function countSteps(
  { start, time, isFromRun }: PointQuery,
  size: number | undefined,
): number | undefined {
  // Without a regular step nobody knows how many there should be
  if (!start || size === undefined) return undefined
  const period = time.getTime() - start.getTime()
  const isFilled = period % size === 0 || (isFromRun && period > size)
  return isFilled ? Math.ceil(period / size) : undefined
}

/** FEWS sends times in the zone of the answer, in hours: "1.0" or "-5.0" */
function getEventTime(
  event: { date: string; time: string },
  timeZone = '0',
): number {
  return (
    convertFewsPiDateTimeToJsDate(event).getTime() -
    Number(timeZone) * STEP_UNITS.hour
  )
}

type ZonedSeries = Series & { timeZone?: string }

/** The steps with a value */
function getValues({ header, events = [], timeZone }: ZonedSeries) {
  const missing = Number(header?.missVal ?? Number.NaN)
  return events
    .map((event) => ({
      time: getEventTime(event, timeZone),
      value: event.value ? Number(event.value) : Number.NaN,
    }))
    .filter(({ value }) => Number.isFinite(value) && value !== missing)
}

const getUnit = ({ header }: Series) => header?.units?.trim() || undefined

/** Such as a hindcast and a forecast: the same quantity in the same steps */
function isSameQuantity(one: Series, other: Series): boolean {
  const describe = (series: Series) => [
    series.header?.parameterId,
    series.header?.qualifierId,
    getUnit(series),
    getStepSize(series),
  ]
  return isEqual(describe(one), describe(other))
}

const isSameMember = (one: Series, other: Series) =>
  one.header?.ensembleMemberId === other.header?.ensembleMemberId

/**
 * The values of all series by their time. FEWS sends all series of a layer,
 * which often follow each other: where one has no value the other has. Only
 * when they contradict each other nobody knows which one is on the map.
 */
function mergeValues(all: ZonedSeries[]) {
  const values = new Map<number, number>()
  const contradictions = new Set<number>()
  for (const { time, value } of all.flatMap(getValues)) {
    const other = values.get(time)
    if (other !== undefined && other !== value) contradictions.add(time)
    values.set(time, value)
  }
  return { values, contradictions: [...contradictions] }
}

/** All series of the member that the map shows */
function getSeries(
  responses: TimeSeriesResponse[],
  ensembleMemberId?: string,
): ZonedSeries[] {
  return responses
    .flatMap(({ timeSeries = [], timeZone }) =>
      timeSeries.map((series) => ({ ...series, timeZone })),
    )
    .filter(({ header }) => {
      const member = header?.ensembleMemberId
      return !member || !ensembleMemberId || member === ensembleMemberId
    })
}

/** The sum over the period; undefined when the steps cannot be added up */
function readSum(
  all: ZonedSeries[],
  { values, contradictions }: ReturnType<typeof mergeValues>,
  query: PointQuery,
): PointResult | undefined {
  const unit = getUnit(all[0])
  const size = getStepSize(all[0])
  const expected = countSteps(query, size)
  if (!query.start || !size || expected === undefined || isRate(unit)) return

  const start = query.start.getTime()
  const isInPeriod = (step: number) =>
    step > start && step <= query.time.getTime()
  if (contradictions.some(isInPeriod)) return { status: 'several' }

  const steps = [...values].filter(([step]) => isInPeriod(step))
  if (steps.length === 0) return { status: 'none', kind: 'sum' }
  // With their steps at other moments a part would count twice
  const moments = new Set(steps.map(([step]) => (step - start) % size))
  if (all.length > 1 && moments.size > 1) return { status: 'several' }

  return {
    status: 'value',
    kind: 'sum',
    unit,
    value: steps.reduce((sum, [, value]) => sum + value, 0),
    steps: {
      found: steps.length,
      expected: Math.max(expected, steps.length),
    },
  }
}

/**
 * A layer of arrows or lines has a series of the direction next to that of the
 * speed. The colours are of the quantity in their unit.
 */
function getColouredSeries(
  all: ZonedSeries[],
  scaleUnit: string | undefined,
): ZonedSeries[] {
  const isOneQuantity = all.every((other) => isSameQuantity(all[0], other))
  if (isOneQuantity || !scaleUnit) return all
  const coloured = all.filter((series) => getUnit(series) === scaleUnit)
  return coloured.length > 0 ? coloured : all
}

/** The number for a point, from the answers to its query */
export function readPointValue(
  responses: TimeSeriesResponse[],
  query: PointQuery,
  /** The unit of the colours of the map */
  scaleUnit?: string,
): PointResult {
  const { ensembleMemberId } = query.filter
  const all = getColouredSeries(
    getSeries(responses, ensembleMemberId),
    scaleUnit,
  )
  const [series] = all
  if (!series) return { status: 'none' }
  const isClear = all.every(
    (other) =>
      isSameQuantity(series, other) &&
      // All that is left is of the member that was asked for
      (ensembleMemberId || isSameMember(series, other)),
  )
  if (!isClear) return { status: 'several' }

  const merged = mergeValues(all)
  const sum = query.kind === 'sum' ? readSum(all, merged, query) : undefined
  if (sum) return sum

  const time = query.time.getTime()
  if (merged.contradictions.includes(time)) return { status: 'several' }
  const value = merged.values.get(time)
  if (value === undefined) return { status: 'none' }
  const kind = query.kind === 'step' ? 'step' : 'stepOnly'
  return { status: 'value', kind, unit: getUnit(series), value }
}

/** Never "0" for a value that is not 0 */
export function formatPointValue(value: number): string {
  const text = Math.abs(value) >= 1 ? value.toFixed(2) : value.toPrecision(3)
  return String(Number(text))
}
