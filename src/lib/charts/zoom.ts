type Range = readonly unknown[]

function toTimeRange(range: Range | undefined): [number, number] | undefined {
  if (range?.length !== 2) return undefined
  const start = Number(range[0])
  const end = Number(range[1])
  return Number.isFinite(start) && Number.isFinite(end)
    ? [start, end]
    : undefined
}

/**
 * Whether two time ranges, as dates or epoch milliseconds, are the same.
 * Date round-trips truncate to whole milliseconds, so sub-millisecond
 * differences count as the same range.
 */
export function isSameTimeRange(
  a: Range | undefined,
  b: Range | undefined,
): boolean {
  const rangeA = toTimeRange(a)
  const rangeB = toTimeRange(b)
  if (!rangeA || !rangeB) return false
  return (
    Math.abs(rangeA[0] - rangeB[0]) < 1 && Math.abs(rangeA[1] - rangeB[1]) < 1
  )
}

const DAY = 86_400_000
const YEAR = 365 * DAY
/** The longest range that can be zoomed out to, as a number of periods */
const MAX_PERIODS = 10
/** The shortest range that can be zoomed in to */
const MIN_RANGE = 60_000
/** A pan keeps its length but for rounding, relative to that length */
const ROUNDING = 1e-6

const getLength = (range: [number, number] | undefined) =>
  range ? range[1] - range[0] : 0

export interface ZoomLimits {
  /** What is shown now: the last zoom, or the whole period */
  from: Range | undefined
  /** The whole period */
  period: Range | undefined
  /** Another range that can always be shown, that of an overview */
  overview?: Range
}

/**
 * The time range to show when the user zooms to `next`. Zooming out ends at ten
 * periods or a year, whichever is longer, and zooming in at a minute. At such
 * a limit it is a range between the one of now and `next`, so that the place
 * the user zooms around stays where it is, and nothing moves any more once the
 * limit is reached. A range that is already beyond a limit can stay.
 */
export function limitZoom(
  next: [Date, Date],
  { from, period, overview }: ZoomLimits,
): [Date, Date] {
  const to = toTimeRange(next)
  const start = toTimeRange(from)
  if (!to || !start) return next
  const [length, before] = [getLength(to), getLength(start)]
  const longest = Math.max(
    MAX_PERIODS * getLength(toTimeRange(period)),
    YEAR,
    getLength(toTimeRange(overview)),
    before,
  )
  const shortest = Math.min(MIN_RANGE, before)
  const isLikeBefore = (value: number) =>
    Math.abs(value - before) <= before * ROUNDING + 2
  if (isLikeBefore(length)) return next
  const limited = Math.min(longest, Math.max(shortest, length))
  if (limited === length) return next
  // Not a part of a millisecond further with each step
  if (isLikeBefore(limited)) return [new Date(start[0]), new Date(start[1])]
  const part = (limited - before) / (length - before)
  const between = (side: 0 | 1) =>
    new Date(start[side] + (to[side] - start[side]) * part)
  return [between(0), between(1)]
}

/** Whether two time ranges, as dates or epoch milliseconds, overlap */
export function overlapsTimeRange(
  a: Range | undefined,
  b: Range | undefined,
): boolean {
  const rangeA = toTimeRange(a)
  const rangeB = toTimeRange(b)
  if (!rangeA || !rangeB) return false
  return rangeA[0] < rangeB[1] && rangeA[1] > rangeB[0]
}
