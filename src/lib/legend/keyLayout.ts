/** What the user chose for the threshold key, nothing before the first time */
export type KeyChoice = 'folded' | 'unfolded' | ''

/** On a narrower map, as on a phone, the key starts as one line */
const MIN_MAP_WIDTH = 400
/** With more levels the list covers too much of the map */
const MAX_LEVELS = 4
/** The part of the map the key may cover unless the user asks for more */
const MAX_PART = 0.4
/** Fewer rows than this are no list to scroll in */
const MIN_ROWS = 2

export interface KeyRoom {
  mapWidth: number
  mapHeight: number
  /** Height between what is at the top and the bottom of the map */
  height: number
  /** Of the other part of the legend, which goes first */
  legendHeight: number
  /** Of the heading, and of one level with the gap below it */
  heading: number
  row: number
  levels: number
  /** In a low window the map comes before the names, see `useLowLayout` */
  isLow?: boolean
}

/** Whether the key is one line instead of a list with names */
export function isKeyFolded(room: KeyRoom, choice: KeyChoice): boolean {
  // Not measured yet
  if (room.mapWidth === 0 || room.mapHeight === 0 || room.row === 0) return true
  const available = room.height - room.legendHeight
  const heightOf = (rows: number) => room.heading + rows * room.row
  if (choice === 'folded') return true
  if (choice === 'unfolded') {
    return available < heightOf(Math.min(room.levels, MIN_ROWS))
  }
  const height = heightOf(room.levels)
  return (
    !!room.isLow ||
    room.mapWidth < MIN_MAP_WIDTH ||
    room.levels > MAX_LEVELS ||
    height > available ||
    height > room.mapHeight * MAX_PART
  )
}

/**
 * How many levels fit in the line, the highest first. That one is always in it.
 *
 * @param widths of each level in the line
 * @param more width of the button for the rest, which is always there
 * @param rows of the levels, when they can have more than one
 */
export function countLevelsInLine(
  widths: number[],
  gap: number,
  more: number,
  available: number,
  rows = 1,
): number {
  let used = more
  let row = 1
  let count = 0
  for (const width of widths) {
    if (used + width + gap > available) {
      row += 1
      used = more
    }
    used += width + gap
    if (row > rows || used > available) break
    count += 1
  }
  return Math.max(1, count)
}
