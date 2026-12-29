import { convertJSDateToFewsPiParameter } from '@/lib/date'

/** FEWS has no drawing for this time and answers with its latest one */
export const LATEST_TIME = convertJSDateToFewsPiParameter(new Date(0))

export interface Drawing {
  src: string
  loadedAt: Date
}

/** Why the drawing is not what the controls say */
export type DrawingStatus =
  /** Without `shown` there is no drawing */
  | {
      kind: 'failed'
      time?: Date
      shown?: { time?: Date; loadedAt: Date }
      /** Not while another time loads */
      canRetry: boolean
    }
  /** The drawing is the right one, but it can be of a while ago */
  | { kind: 'notRefreshed'; loadedAt: Date }
  /** The drawing is of a while ago, and the next one is on its way */
  | { kind: 'old'; loadedAt: Date }
  | { kind: 'listFailed'; isLatestShown: boolean }
  /** The chosen time is outside the dates of the display */
  | { kind: 'outside'; time: Date }

export interface DrawingState {
  /** What the controls say */
  wanted?: string
  /** What is really drawn */
  drawn?: Drawing
  /** What could not be loaded, since the last drawing */
  failed?: string
  /** The wanted drawing is on its way */
  isLoading: boolean
  /** A request is under way, and what is drawn was loaded a while ago */
  isOld: boolean
  hasListFailed: boolean
  /** The chosen time, when that is outside the dates of the display */
  outsideTime?: Date
}

/** The time that the address of a drawing asks for; undefined for the latest */
export function getDrawingTime(src: string): Date | undefined {
  const query = src.slice(src.indexOf('?') + 1)
  const time = new URLSearchParams(query).get('time')
  return !time || time === LATEST_TIME ? undefined : new Date(time)
}

/** The time, when a display with these dates has no drawing for it */
export function getOutsideTime(
  time: Date | undefined,
  dates: Date[],
): Date | undefined {
  const [first] = dates
  const last = dates.at(-1)
  if (!time || !first || !last || Number.isNaN(time.getTime())) return undefined
  return time < first || time > last ? time : undefined
}

export function getDrawingStatus(
  state: DrawingState,
): DrawingStatus | undefined {
  const { wanted, drawn, failed, isLoading } = state
  const isWantedShown = wanted !== undefined && drawn?.src === wanted
  if (failed !== undefined && failed === drawn?.src && isWantedShown) {
    return { kind: 'notRefreshed', loadedAt: drawn.loadedAt }
  }
  // Back at what is drawn, the failure of another time is no longer of interest
  if (failed !== undefined && !isWantedShown && (drawn || !isLoading)) {
    return {
      kind: 'failed',
      time: getDrawingTime(failed),
      shown: drawn && {
        time: getDrawingTime(drawn.src),
        loadedAt: drawn.loadedAt,
      },
      canRetry: !isLoading,
    }
  }
  if (state.isOld && drawn) return { kind: 'old', loadedAt: drawn.loadedAt }
  const isLatestShown = isWantedShown && !getDrawingTime(wanted)
  if (state.hasListFailed) return { kind: 'listFailed', isLatestShown }
  if (state.outsideTime && isLatestShown) {
    return { kind: 'outside', time: state.outsideTime }
  }
  return undefined
}
