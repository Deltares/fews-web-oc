/**
 * The index of the first item at or after `time`, in items in ascending order
 * of time; the number of items when there is none.
 */
export function findIndexFrom<T>(
  items: readonly T[],
  time: number,
  timeOf: (item: T) => number,
): number {
  let low = 0
  let high = items.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (timeOf(items[middle]) < time) low = middle + 1
    else high = middle
  }
  return low
}

/**
 * The one rule for the nearest step: the index of the item nearest to `time`,
 * of two items equally near the earlier one. A time before or after all items
 * gives the first or last one. -1 without items or without a valid time.
 * The items must be in ascending order of time.
 */
export function findNearestIndex<T>(
  items: readonly T[],
  time: number,
  timeOf: (item: T) => number,
): number {
  if (items.length === 0 || Number.isNaN(time)) return -1
  const next = findIndexFrom(items, time, timeOf)
  if (next === 0) return 0
  if (next === items.length) return items.length - 1
  const isEarlier = time - timeOf(items[next - 1]) <= timeOf(items[next]) - time
  return isEarlier ? next - 1 : next
}

/** {@link findNearestIndex} for dates */
export function findNearestDateIndex(
  dates: readonly Date[],
  targetDate: Date,
): number {
  return findNearestIndex(dates, targetDate.getTime(), (date) => date.getTime())
}
