/** Track of the elevation slider, and how short it may get */
const TRACK = 200
const MIN_TRACK = 100
/** On a map without any room. Still a target of the size of a finger */
const LEAST_TRACK = 44
const SLIDER_PADDING = 14
/** The value at an end of the track sticks out of the slider */
const OVERHANG = 9
/** What the slider needs next to its track */
const EXTRA = SLIDER_PADDING + 2 * OVERHANG
const SPACE = 4
/** Between legend and slider, when the legend leaves room for it */
const GAP = 24
const TOP_MARGIN = 8
const MIN_LEGEND = 60
/** Of a legend that needs all of a low map */
const EDGE = 1
/** The distance of the slider to the right side of the map */
const RIGHT = 5

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export interface SliderObstacle extends Box {
  /** On a map without room for all, the lowest ranks are covered first */
  rank: 1 | 2 | 3
}

export interface SliderPlacement {
  /** Distance to the right side of the map */
  right: number
  /** Distance to the bottom of the map */
  bottom: number
  /** Height of the track */
  track: number
}

interface Room {
  right: number
  top: number
  bottom: number
}

/** The free parts of a column of the map, from the top */
function freeParts(
  height: number,
  blockers: Box[],
): { top: number; bottom: number }[] {
  const parts = []
  let top = SPACE
  for (const blocker of blockers.toSorted((a, b) => a.top - b.top)) {
    const bottom = Math.min(blocker.top, height) - SPACE
    if (bottom > top) parts.push({ top, bottom })
    top = Math.max(top, blocker.bottom + SPACE)
  }
  if (height - SPACE > top) parts.push({ top, bottom: height - SPACE })
  return parts
}

const trackIn = ({ top, bottom }: Room) => Math.min(TRACK, bottom - top - EXTRA)

/**
 * The places with room for the slider, from the side of the map, that cover
 * nothing or only what has the lowest ranks
 */
function getRooms(
  map: { width: number; height: number },
  obstacles: SliderObstacle[],
  width: number,
): Room[] {
  const columns = [
    RIGHT,
    ...obstacles.map((obstacle) => map.width - obstacle.left + SPACE),
  ]
    .filter((right) => right >= RIGHT && right + width <= map.width)
    .toSorted((a, b) => a - b)

  for (const rank of [1, 2, 3]) {
    const rooms = columns.flatMap((right) => {
      const blockers = obstacles.filter(
        (obstacle) =>
          obstacle.rank >= rank &&
          obstacle.left < map.width - right &&
          obstacle.right > map.width - right - width,
      )
      return freeParts(map.height, blockers).map((part) => ({ right, ...part }))
    })
    const large = rooms.filter((room) => trackIn(room) >= LEAST_TRACK)
    if (large.length > 0) return large
  }
  return []
}

/**
 * How far the slider comes from the side of the map in the nearest place with
 * room for it, also when it would be longer further from the side
 */
export function nearestReach(
  map: { width: number; height: number },
  obstacles: SliderObstacle[],
  width: number,
): number {
  const [nearest] = getRooms(map, obstacles, width)
  return Math.ceil((nearest?.right ?? RIGHT) + width)
}

/**
 * Where the elevation slider goes, to cover nothing else on the map. It stays
 * in the corner at its base when it is free there. Else its track gets shorter
 * or it goes further from the side, such as past a column of tools.
 *
 * @param map size of the map
 * @param obstacles what is on the map, from the top left of the map
 * @param width of the slider with its value, which sticks out to the left
 * @param base distance of the slider to the bottom when nothing is in its way
 */
export function placeSlider(
  map: { width: number; height: number },
  obstacles: SliderObstacle[],
  width: number,
  base: number,
): SliderPlacement {
  const preferredBottom = map.height - base + OVERHANG
  const size = ({ top, bottom }: Room) => bottom - top
  const fit = (room: Room, track: number): SliderPlacement => {
    const bottom = Math.min(
      room.bottom,
      Math.max(preferredBottom, room.top + track + EXTRA),
    )
    return {
      right: Math.round(room.right),
      bottom: Math.round(map.height - bottom + OVERHANG),
      track: Math.floor(track),
    }
  }

  const rooms = getRooms(map, obstacles, width)
  if (rooms.length > 0) {
    // The column nearest to the side with a slider of a good length, and there
    // the part nearest to the base
    const good = rooms.filter((room) => trackIn(room) >= MIN_TRACK)
    if (good.length > 0) {
      const distance = (room: Room) =>
        Math.abs(
          map.height -
            fit(room, trackIn(room)).bottom +
            OVERHANG -
            preferredBottom,
        )
      const [best] = good
        .filter((room) => room.right === good[0].right)
        .toSorted((a, b) => distance(a) - distance(b))
      return fit(best, trackIn(best))
    }
    const [longest] = rooms.toSorted((a, b) => size(b) - size(a))
    return fit(longest, trackIn(longest))
  }
  return { right: RIGHT, bottom: Math.round(base), track: LEAST_TRACK }
}

/** What the elevation slider needs above a legend that reaches under it */
export const ABOVE_LEGEND = GAP + MIN_TRACK + SLIDER_PADDING

/**
 * The height the legend may have to stay on the map, below what is at the top
 * of it, and to leave room for the elevation slider when it reaches under it.
 *
 * @param least what it needs, such as for the levels: that goes before the
 * other things on the map, but the legend is never higher than the map
 */
export function maxLegendHeight(
  mapHeight: number,
  legendBottom: number,
  underSlider: boolean,
  topInset = 0,
  least = 0,
): number {
  const onMap = Math.max(0, mapHeight - legendBottom - EDGE)
  const slider = underSlider ? ABOVE_LEGEND : 0
  const room = mapHeight - legendBottom - TOP_MARGIN - slider - topInset
  return Math.min(onMap, Math.max(MIN_LEGEND, least, room))
}
