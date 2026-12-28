/** A period, of which a side without a time is the one of each display */
export interface TimeWindow {
  startTime?: Date
  endTime?: Date
}

const MINUTE = 60_000
const MIN_MOVE_MS = 5 * MINUTE
const MIN_MOVE_PART = 0.01

/** How far a moving window moves before the data is asked for another one */
function getMove({ startTime, endTime }: TimeWindow, now: Date): number {
  const start = (startTime ?? now).getTime()
  const end = (endTime ?? now).getTime()
  return Math.max(MIN_MOVE_MS, MIN_MOVE_PART * Math.abs(end - start))
}

/** Whether a request has the start that is shown, and not much before it */
function coversStart(request?: Date, shown?: Date, move = 0): boolean {
  if (!request || !shown) return request === shown
  return (
    request <= shown && shown.getTime() - request.getTime() <= move + MINUTE
  )
}

function coversEnd(request?: Date, shown?: Date): boolean {
  if (!request || !shown) return request === shown
  return shown <= request
}

/**
 * The window to ask data for while a window moves with the time. It stays the
 * same until the window that is shown has moved by a clear part, so not every
 * synchronisation is another period. Until then it covers what is shown: it
 * has room at the end, where new values come in.
 * @param shown - The window that is shown now.
 * @param now - The FEWS time.
 * @param previous - The window that was asked for before, if it is still that
 * of the same choice.
 */
export function getRequestWindow(
  shown: TimeWindow,
  now: Date,
  previous?: TimeWindow,
): TimeWindow {
  const move = getMove(shown, now)
  if (
    previous &&
    coversStart(previous.startTime, shown.startTime, move) &&
    coversEnd(previous.endTime, shown.endTime)
  ) {
    return previous
  }
  const { startTime, endTime } = shown
  return {
    // A minute earlier, as a synchronisation can set the clock back a little
    startTime:
      startTime &&
      new Date((Math.floor(startTime.getTime() / MINUTE) - 1) * MINUTE),
    endTime:
      endTime &&
      new Date(Math.ceil((endTime.getTime() + move) / MINUTE) * MINUTE),
  }
}
