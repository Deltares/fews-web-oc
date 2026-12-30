import { describe, expect, it } from 'vite-plus/test'
import { overlaps, ROW, type Box } from './endLabels'
import {
  crosses,
  DOT_RADIUS,
  placeHighest,
  toSegments,
  type HighestPlaceOptions,
  type HighestPoint,
  type Segment,
} from './highestLabels'

const area: Box = { x: 40, y: 0, width: 300, height: 200 }
const WIDTH = 100

/** A peak that falls away at both sides */
const point = (x = 200, y = 60, more: Partial<HighestPoint> = {}) => ({
  id: 'a',
  x,
  y,
  width: WIDTH,
  line: [
    [
      { x: x - 60, y: y + 120 },
      { x, y },
    ],
    [
      { x, y },
      { x: x + 60, y: y + 120 },
    ],
  ] as Segment[],
  ...more,
})

const place = (
  points: HighestPoint[],
  options: Partial<HighestPlaceOptions> = {},
) =>
  placeHighest(points, {
    area,
    obstacles: [],
    rules: [],
    lines: [],
    ...options,
  })

/** Where the text is */
function getBox(
  points: HighestPoint[],
  options?: Partial<HighestPlaceOptions>,
) {
  const [first] = place(points, options)
  if (!first) return undefined
  const { x, y, width } = points.find(({ id }) => id === first.id)!
  return {
    x: x + first.dx - width / 2,
    y: y + first.dy - ROW / 2,
    width,
    height: ROW,
  }
}

describe('crosses', () => {
  const box: Box = { x: 10, y: 10, width: 10, height: 10 }

  it.each<[string, Segment, boolean]>([
    [
      'through it',
      [
        { x: 0, y: 0 },
        { x: 30, y: 30 },
      ],
      true,
    ],
    [
      'within it',
      [
        { x: 12, y: 12 },
        { x: 14, y: 13 },
      ],
      true,
    ],
    [
      'past a corner',
      [
        { x: 0, y: 15 },
        { x: 15, y: 35 },
      ],
      false,
    ],
    [
      'that ends before it',
      [
        { x: 0, y: 15 },
        { x: 9, y: 15 },
      ],
      false,
    ],
    [
      'upright through it',
      [
        { x: 15, y: 0 },
        { x: 15, y: 30 },
      ],
      true,
    ],
    [
      'upright beside it',
      [
        { x: 25, y: 0 },
        { x: 25, y: 30 },
      ],
      false,
    ],
    [
      'level above it',
      [
        { x: 0, y: 5 },
        { x: 30, y: 5 },
      ],
      false,
    ],
  ])('knows a line %s', (_name, segment, expected) => {
    expect(crosses(segment, box)).toBe(expected)
  })
})

describe('toSegments', () => {
  const at = (x: number, y: number) => ({ x, y })

  it('has a segment between each two values, not over a missing one', () => {
    const [a, b, c, d] = [at(0, 1), at(5, 2), at(9, 3), at(14, 4)]
    expect(toSegments([a, b, undefined, c, d])).toEqual([
      [a, b],
      [c, d],
    ])
    expect(toSegments([a, undefined, b])).toEqual([])
  })

  it('has the lowest and highest of many values in one pixel', () => {
    const inPixel = [5, 9, 1, 6, 4].map((y, index) => at(3 + index / 10, y))
    const segments = toSegments([at(0, 0), ...inPixel, at(8, 7)])
    const ys = segments.map(([from, to]) => [from.y, to.y])
    expect(ys).toEqual([
      [0, 5],
      [5, 9],
      [9, 1],
      [1, 4],
      [4, 7],
    ])
  })
})

describe('placeHighest', () => {
  it('puts a text right above its value', () => {
    const [{ dx, dy }] = place([point()])
    expect(dx).toBe(0)
    expect(dy).toBeLessThan(-DOT_RADIUS - ROW / 2)
  })

  it.each([45, 335])('stays in the plot near its edge, at %i', (x) => {
    const box = getBox([point(x)])!
    expect(box.x).toBeGreaterThanOrEqual(area.x)
    expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width)
    expect(Math.abs(box.x + box.width / 2 - x)).toBeLessThanOrEqual(
      WIDTH / 2 + DOT_RADIUS,
    )
  })

  it('gives way to another text, but stays beside its value', () => {
    const other: Box = { x: 140, y: 40, width: 40, height: 12 }
    const box = getBox([point()], { obstacles: [other] })!
    expect(overlaps(box, other)).toBe(false)
  })

  it('is left out when nothing around the value is free', () => {
    const obstacles: Box[] = [
      { x: 60, y: 10, width: 270, height: 40 },
      { x: 40, y: 50, width: 140, height: 40 },
      { x: 220, y: 50, width: 120, height: 40 },
    ]
    expect(place([point()], { obstacles })).toEqual([])
  })

  it('is left out when something is over the value', () => {
    const other: Box = { x: 195, y: 58, width: 20, height: 60 }
    expect(place([point()], { obstacles: [other] })).toEqual([])
  })

  it('has no level, T0 or now between a value and its text', () => {
    const level: Box = { x: 40, y: 54, width: 300, height: 1 }
    const box = getBox([point()], { rules: [level] })
    // Above the level it would seem to be higher than the level
    if (box) expect(box.y).toBeGreaterThan(level.y)
    const now: Box = { x: 190, y: 0, width: 2, height: 200 }
    const beside = getBox([point()], { rules: [now] })!
    expect(beside.x).toBeGreaterThan(now.x + now.width)
  })

  it('stays clear of other lines', () => {
    const line: Segment = [
      { x: 40, y: 40 },
      { x: 340, y: 40 },
    ]
    const box = getBox([point()], { lines: [line] })
    if (box) expect(crosses(line, box)).toBe(false)
    const near = [30, 40, 50, 60, 70, 80].map((y): Segment => [
      { x: 40, y },
      { x: 340, y },
    ])
    expect(place([point()], { lines: near })).toEqual([])
  })

  it('stays where it is as long as that is free', () => {
    const previous = [{ id: 'a', dx: 25, dy: -14 }]
    expect(place([point()], { previous })).toEqual(previous)
    const other: Box = { x: 250, y: 30, width: 40, height: 30 }
    expect(place([point()], { previous, obstacles: [other] })).not.toEqual(
      previous,
    )
  })

  it('keeps two texts apart, or leaves out the second one', () => {
    const points = [point(), point(210, 62, { id: 'b' })]
    const [first, second] = place(points)
    const boxes = [first, second].map(({ dx, dy }, index) => ({
      x: points[index].x + dx - WIDTH / 2,
      y: points[index].y + dy - ROW / 2,
      width: WIDTH,
      height: ROW,
    }))
    expect(overlaps(boxes[0], boxes[1])).toBe(false)
    const rest: Box = { x: 265, y: 0, width: 75, height: 200 }
    expect(place(points, { obstacles: [rest] }).map(({ id }) => id)).toEqual([
      'a',
    ])
  })

  it('is left out in a plot that is narrower than its text', () => {
    const narrow = { ...area, x: 170, width: 60 }
    expect(place([point()], { area: narrow })).toEqual([])
  })
})
