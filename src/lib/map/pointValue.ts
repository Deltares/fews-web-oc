import type {
  TimeSeriesGridActionsFilter,
  TimeSeriesResponse,
} from '@deltares/fews-pi-requests'
import bbox from '@turf/bbox'
import circle from '@turf/circle'
import { toMercator } from '@turf/projection'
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

export interface PointQuery {
  /** As that of the chart of a point */
  filter: Omit<TimeSeriesGridActionsFilter, 'documentFormat'>
  kind: PointValueKind
  time: Date
  /** The sum is of the steps after this time */
  start?: Date
  /** The sum starts with the run, and not a fixed period before its end */
  isFromRun?: boolean
}

export interface PictureInfo {
  /** Of the layer, in their order */
  times: Date[]
  aggregationType?: string
  runStart?: Date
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
  if (label && aggregationType === 'Accumulation') {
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
  /** `several`: FEWS does not say which of its series is on the map */
  | { status: 'none' | 'several' }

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

/** Such as mm/h: adding up the steps of a rate is no sum */
function isRate(unit: string | undefined): boolean {
  return /\/ ?\d* ?(s|sec|min|h|hr|hour|d|day)$|\b(s|h|d)(-1|⁻¹)$/i.test(
    unit?.trim() ?? '',
  )
}

/** How many steps the period has; undefined when they do not fill it */
function countSteps(
  { start, time, isFromRun }: PointQuery,
  size: number | undefined,
  times: Date[],
): number | undefined {
  if (!start) return undefined
  const period = time.getTime() - start.getTime()
  if (size !== undefined) {
    const isFilled = period % size === 0 || (isFromRun && period > size)
    return isFilled ? Math.ceil(period / size) : undefined
  }
  // Without a regular step the times of the layer are the steps
  const steps = times.filter((step) => step > start && step <= time)
  const before = times.findLast((step) => step < time)
  const isLonger = before && time.getTime() - before.getTime() > period
  if (steps.length === 0 || isLonger) return undefined
  const [first, second] = times
  const interval = second ? second.getTime() - first.getTime() : 0
  // The period can start before the data does
  const missing =
    interval > 0
      ? Math.ceil((first.getTime() - start.getTime()) / interval) - 1
      : 0
  return steps.length + Math.max(missing, 0)
}

/** The number for a point, from the answer to its query */
export function readPointValue(
  response: TimeSeriesResponse,
  query: PointQuery,
  times: Date[],
): PointResult {
  const { ensembleMemberId } = query.filter
  const all = (response.timeSeries ?? []).filter(({ header }) => {
    const member = header?.ensembleMemberId
    return !member || !ensembleMemberId || member === ensembleMemberId
  })
  if (all.length > 1) return { status: 'several' }
  const [series] = all
  if (!series) return { status: 'none' }

  const missing = Number(series.header?.missVal ?? Number.NaN)
  const values = (series.events ?? [])
    .map((event) => ({
      time: convertFewsPiDateTimeToJsDate(event),
      value: event.value ? Number(event.value) : Number.NaN,
    }))
    .filter(({ value }) => Number.isFinite(value) && value !== missing)
  const unit = series.header?.units?.trim() || undefined

  const { start, time } = query
  if (query.kind === 'sum' && start && !isRate(unit)) {
    const expected = countSteps(query, getStepSize(series), times)
    if (expected !== undefined) {
      const steps = values.filter(
        (step) => step.time > start && step.time <= time,
      )
      if (steps.length === 0) return { status: 'none' }
      return {
        status: 'value',
        kind: 'sum',
        unit,
        value: steps.reduce((sum, step) => sum + step.value, 0),
        steps: {
          found: steps.length,
          expected: Math.max(expected, steps.length),
        },
      }
    }
  }

  const step = values.find((step) => step.time.getTime() === time.getTime())
  if (!step) return { status: 'none' }
  const kind = query.kind === 'step' ? 'step' : 'stepOnly'
  return { status: 'value', kind, unit, value: step.value }
}

/** Never "0" for a value that is not 0 */
export function formatPointValue(value: number): string {
  const text = Math.abs(value) >= 1 ? value.toFixed(2) : value.toPrecision(3)
  return String(Number(text))
}
