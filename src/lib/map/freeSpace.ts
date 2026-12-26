/** Where a location can be seen: the parts of the map that nothing covers. */

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Shift {
  x: number
  y: number
}

/** Of one cell, in px. A control is larger than this. */
const CELL = 20

/**
 * The smallest shift that brings the box into free space, none when it is
 * already there. Of a box that does not fit anywhere the middle counts, as
 * large a part of it as can be. Undefined when there is no free space at all.
 *
 * `isFree` tells whether a point of the map, in px, is not covered.
 */
export function getSmallestShift(
  box: Box,
  size: { width: number; height: number },
  isFree: (x: number, y: number) => boolean,
): Shift | undefined {
  const middle = {
    x: (box.left + box.right) / 2,
    y: (box.top + box.bottom) / 2,
  }
  const free = memoize(size, isFree)
  for (const share of [1, 0.5, 0.25, 0]) {
    const part = {
      left: middle.x + (box.left - middle.x) * share,
      right: middle.x + (box.right - middle.x) * share,
      top: middle.y + (box.top - middle.y) * share,
      bottom: middle.y + (box.bottom - middle.y) * share,
    }
    const shift = getShiftOfPart(part, size, free)
    if (shift) return shift
  }
  return undefined
}

function getShiftOfPart(
  part: Box,
  size: { width: number; height: number },
  isFree: (x: number, y: number) => boolean,
): Shift | undefined {
  const fits = (shift: Shift) => {
    for (const x of steps(part.left + shift.x, part.right + shift.x)) {
      for (const y of steps(part.top + shift.y, part.bottom + shift.y)) {
        if (!isFree(x, y)) return false
      }
    }
    return true
  }
  const none = { x: 0, y: 0 }
  if (fits(none)) return none

  const shifts: Shift[] = []
  for (const x of positions(part.left, part.right, size.width)) {
    for (const y of positions(part.top, part.bottom, size.height)) {
      shifts.push({ x, y })
    }
  }
  const distance = ({ x, y }: Shift) => Math.hypot(x, y)
  shifts.sort((a, b) => distance(a) - distance(b))
  return shifts.find(fits)
}

/** From `start` to `end` in steps of at most a cell, with both */
function steps(start: number, end: number): number[] {
  const count = Math.ceil((end - start) / CELL)
  if (count === 0) return [start]
  return Array.from(
    { length: count + 1 },
    (_, index) => start + ((end - start) * index) / count,
  )
}

/** The shifts along one axis that leave the part inside the map */
function positions(start: number, end: number, length: number): number[] {
  const first = -start
  const last = length - end
  if (last < first) return []
  // None is among them, so that it is only moved along the axis it has to
  const isInside = first <= 0 && last >= 0
  return isInside ? [0, ...steps(first, last)] : steps(first, last)
}

/** Asks per cell, since many shifts look at the same places */
function memoize(
  size: { width: number; height: number },
  isFree: (x: number, y: number) => boolean,
) {
  const known = new Map<string, boolean>()
  return (x: number, y: number) => {
    if (x < 0 || y < 0 || x > size.width || y > size.height) return false
    const column = Math.floor(x / (CELL / 2))
    const row = Math.floor(y / (CELL / 2))
    const key = `${column},${row}`
    let answer = known.get(key)
    if (answer === undefined) {
      answer = isFree(
        Math.min((column + 0.5) * (CELL / 2), size.width - 1),
        Math.min((row + 0.5) * (CELL / 2), size.height - 1),
      )
      known.set(key, answer)
    }
    return answer
  }
}
