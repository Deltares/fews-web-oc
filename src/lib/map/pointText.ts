import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { formatPointValue, type GridPoint } from '@/lib/map/pointValue'
import type { PointState } from '@/services/usePointValue'
import { formatDuration } from '@/lib/time/duration'

type Translate = (key: string, named?: Record<string, unknown>) => string

export interface PointText {
  /** The value with its unit, or why there is none */
  main: string
  /** It is a number, not a reason */
  isValue: boolean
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
  const kind = state.status === 'value' ? state.kind : query.kind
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

export function getPointText(
  state: PointState,
  point: GridPoint,
  /** The member of the ensemble that the map shows, if there is a choice */
  member: string | undefined,
  t: Translate,
): PointText {
  let main = '…'
  if (state.status === 'value') {
    main = [formatPointValue(state.value), state.unit].filter(Boolean).join(' ')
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
    isValue: state.status === 'value',
    details,
    place,
    spoken: isKnown ? [main, ...details, place].join(', ') : '',
  }
}
