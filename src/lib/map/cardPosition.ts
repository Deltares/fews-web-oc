interface Spot {
  x: number
  y: number
}
interface Size {
  width: number
  height: number
}

/** From the location to the card, clear of its icon */
const GAP = 14
/** The height of the marker on a selected location */
const MARKER = 34
/** From the card to the edge of the map */
const MARGIN = 4

const STEP = 10

const clamp = (value: number, max: number) =>
  Math.max(MARGIN, Math.min(value, max))

/**
 * The top left corner of a card next to a spot of the map: above it, or else
 * on the first other side where nothing covers the card. All in px.
 */
export function getCardPosition(
  spot: Spot,
  card: Size,
  map: Size,
  hasMarker: boolean,
  isFree: (x: number, y: number) => boolean,
): Spot {
  const maxX = map.width - card.width - MARGIN
  const maxY = map.height - card.height - MARGIN
  const above = spot.y - card.height - GAP - (hasMarker ? MARKER : 0)
  const below = spot.y + GAP
  const middleX = clamp(spot.x - card.width / 2, maxX)
  const middleY = clamp(spot.y - card.height / 2, maxY)
  // Also aside, as far as it still touches the location, for a menu that
  // covers a part of it
  const aside = Array.from(
    { length: Math.floor(card.width / 2 / STEP) },
    (_, index) => (index + 1) * STEP,
  ).flatMap((shift) => [middleX - shift, middleX + shift])
  const sides: Spot[] = [
    { x: middleX, y: above },
    { x: middleX, y: below },
    { x: spot.x + GAP, y: middleY },
    { x: spot.x - card.width - GAP, y: middleY },
    ...[above, below].flatMap((y) => aside.map((x) => ({ x, y }))),
  ]
  const isInside = ({ x, y }: Spot) =>
    x >= MARGIN && y >= MARGIN && x <= maxX && y <= maxY
  const isClear = ({ x, y }: Spot) =>
    [x + 1, x + card.width / 2, x + card.width - 1].every((column) =>
      [y + 1, y + card.height / 2, y + card.height - 1].every((row) =>
        isFree(column, row),
      ),
    )
  const inside = sides.filter(isInside)
  return inside.find(isClear) ?? inside[0] ?? sides[1]
}
