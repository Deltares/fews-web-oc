import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { formatPointValue, type GridPoint } from '@/lib/map/pointValue'
import { getCompassPoint } from '@/lib/map/velocity'
import type { PointState } from '@/services/usePointValue'
import { formatDuration } from '@/lib/time/duration'

type Translate = (key: string, named?: Record<string, unknown>) => string

export interface PointText {
  /** The value with its unit, or why there is none */
  main: string
  /** The parts of `main`, when that is a value and not a reason */
  value?: { number: string; unit?: string; direction?: string }
  /** What the value is of */
  details: string[]
  place: string
  /** For screen readers; empty while there is nothing to tell yet */
  spoken: string
}

function formatPlace({ lat, lng }: GridPoint): string {
  const part = (value: number, positive: string, negative: string) =>
    `${Math.abs(value).toFixed(3)}° ${value < 0 ? negative : positive}`
  return `${part(lat, 'N', 'S')}, ${part(lng, 'E', 'W')}`
}

function getPeriod(state: PointState, t: Translate): string[] {
  if (state.status === 'waiting') {
    return state.isBusy ? [t('pointValue.whenResting')] : []
  }
  const { query } = state
  if (!query) return []
  // Whether FEWS has what a sum needs is only known from its answer
  const asked = query.kind === 'sum' ? 'step' : query.kind
  const kind = ('kind' in state && state.kind) || asked
  const time = formatDisplayDate(query.time, 'shortDateTime')
  if (kind === 'step') return [t('pointValue.at', { time })]
  if (kind === 'stepOnly' || !query.start) {
    return [t('pointValue.stepOnly', { time })]
  }
  if (query.isFromRun) {
    const start = formatDisplayDate(query.start, 'shortDateTime')
    return [t('pointValue.sumFrom', { start, time })]
  }
  const period = formatDuration(query.time.getTime() - query.start.getTime())
  return [t('pointValue.sum', { period, time })]
}

function getSteps(state: PointState, t: Translate): string[] {
  if (state.status !== 'value' || !state.steps) return []
  const { found, expected } = state.steps
  if (found < expected) return [t('pointValue.stepsOf', { found, expected })]
  return [t(found === 1 ? 'pointValue.oneStep' : 'pointValue.steps', { found })]
}

type VelocityState = Extract<PointState, { status: 'velocity' }>

function getDirectionText(
  { direction, isDirectionRough }: VelocityState,
  t: Translate,
): string | undefined {
  if (direction === undefined) return undefined
  const key = isDirectionRough ? 'roughly' : 'towards'
  const compass = t(`pointValue.compass.${getCompassPoint(direction)}`)
  return t(`pointValue.${key}`, { degrees: direction, compass })
}

function getVelocityText(
  state: VelocityState,
  t: Translate,
): Pick<PointText, 'main' | 'value'> {
  const { speed, decimals, unit, isDirectionOnly } = state
  const direction = getDirectionText(state, t)
  if (isDirectionOnly) {
    return { main: direction ?? t('pointValue.noDirection') }
  }
  const value = { number: speed.toFixed(decimals), unit, direction }
  const amount = [value.number, unit].filter(Boolean).join(' ')
  return { main: [amount, direction].filter(Boolean).join(' · '), value }
}

export function getPointText(
  state: PointState,
  point: GridPoint,
  /** The member of the ensemble that the map shows, if there is a choice */
  member: string | undefined,
  t: Translate,
): PointText {
  let main = '…'
  let value: PointText['value']
  if (state.status === 'value') {
    value = { number: formatPointValue(state.value), unit: state.unit }
    main = [value.number, value.unit].filter(Boolean).join(' ')
  } else if (state.status === 'velocity') {
    ;({ main, value } = getVelocityText(state, t))
  } else if (state.status !== 'waiting') {
    main = t(`pointValue.${state.status}`)
  }
  const details = [...getPeriod(state, t), ...getSteps(state, t)]
  if (member && details.length > 0) {
    details.push(t('ensembles.memberName', { member }))
  }
  const place = formatPlace(point)
  const isKnown = state.status !== 'waiting' && state.status !== 'reading'
  return {
    main,
    value,
    details,
    place,
    spoken: isKnown ? [main, ...details, place].join(', ') : '',
  }
}
