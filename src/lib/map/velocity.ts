/**
 * The speed and direction at a point, from the picture that the streamlines are
 * drawn from: the velocities of FEWS to the east (red) and to the north
 * (green), in 8 bits each.
 */
import { toMercator } from '@turf/projection'
import type { GridPoint } from '@/lib/map/pointValue'

export interface VelocityField {
  /** Rows from north to south, of 3 or 4 bytes per pixel */
  data: Uint8Array | Uint8ClampedArray
  width: number
  height: number
  /** A byte of 0 is the offset, one of 255 the offset plus the scale */
  uOffset: number
  vOffset: number
  uScale: number
  vScale: number
  /** West, south, east and north, in the metres of the map */
  area: [number, number, number, number]
  /** Of the velocities */
  time: Date
}

export type VelocityReading =
  | {
      status: 'velocity'
      speed: number
      /** As many as the steps of the picture can tell apart */
      decimals: number
      /** Where to, clockwise from north; not when the speed is about zero */
      direction?: number
      /** Too slow for degrees: only the point of the compass */
      isDirectionRough?: boolean
    }
  /** The picture has no velocity there */
  | { status: 'none' }
  /** The picture is of another part of the map */
  | { status: 'outOfView' }

const NUMBERS = [
  'width',
  'height',
  'uOffset',
  'vOffset',
  'uScale',
  'vScale',
] as const

type Members = Record<string, unknown> | null | undefined

/**
 * What the layer of the visualiser has of the picture that it draws. These are
 * private members of the library, so undefined when they are not as expected.
 */
export function getVelocityField(
  layer: unknown,
  time: number | undefined,
): VelocityField | undefined {
  const members = layer as Members
  const image = (members?.visualiser as Members)?.velocityImage as Members
  const area = members?.boundingBoxWMS
  if (!image || !Number.isFinite(time)) return undefined
  if (!Array.isArray(area) || area.length !== 4) return undefined
  if (!area.every(Number.isFinite)) return undefined
  if (!NUMBERS.every((name) => Number.isFinite(image[name]))) return undefined

  const { data, width, height } = image as unknown as VelocityField
  const isBytes =
    data instanceof Uint8Array || data instanceof Uint8ClampedArray
  const samples = isBytes ? data.length / (width * height) : 0
  if (samples !== 3 && samples !== 4) return undefined

  const { uOffset, vOffset, uScale, vScale } = image as unknown as VelocityField
  return {
    data,
    width,
    height,
    uOffset,
    vOffset,
    uScale,
    vScale,
    area: area as VelocityField['area'],
    time: new Date(time!),
  }
}

/** Around the earth, in the metres of the map */
const WORLD = 2 * Math.PI * 6_378_137

/** The index of the pixel of a point; undefined outside the picture */
function findPixel(
  { width, height, area: [west, south, east, north] }: VelocityField,
  { lng, lat }: GridPoint,
): number | undefined {
  const [, y] = toMercator([0, lat])
  // The same place in the copy of the world that the picture has
  const east0 = (lng / 360) * WORLD - west
  const x = ((east0 % WORLD) + WORLD) % WORLD
  if (x > east - west || y < south || y > north) return undefined

  const column = Math.floor((x / (east - west)) * width)
  const row = Math.floor(((north - y) / (north - south)) * height)
  return Math.min(row, height - 1) * width + Math.min(column, width - 1)
}

/** Below this many steps of the picture, noise decides the direction */
const STEPS_WITHOUT_DIRECTION = 2
/** Below this many, the direction can be many degrees off */
const STEPS_FOR_DEGREES = 10

/** Of the pixel of the point itself, without its neighbours */
export function readVelocity(
  field: VelocityField,
  point: GridPoint,
): VelocityReading {
  const pixel = findPixel(field, point)
  if (pixel === undefined) return { status: 'outOfView' }

  const { data, width, height, uOffset, vOffset, uScale, vScale } = field
  const samples = data.length / (width * height)
  const at = pixel * samples
  const [red, green] = [data[at], data[at + 1]]
  const isTransparent = samples === 4 && data[at + 3] === 0
  if (isTransparent || (red === 255 && green === 255)) return { status: 'none' }

  const u = uOffset + (red / 255) * uScale
  const v = vOffset + (green / 255) * vScale
  const speed = Math.hypot(u, v)
  const step = Math.max(Math.abs(uScale), Math.abs(vScale)) / 255
  // Never finer than the step
  const decimals =
    step > 0
      ? Math.min(6, Math.max(0, Math.floor(-Math.log10(step) + 1e-9)))
      : 2
  const degrees = (Math.atan2(u, v) * 180) / Math.PI
  const direction =
    speed > STEPS_WITHOUT_DIRECTION * step
      ? (Math.round(degrees) + 360) % 360
      : undefined
  const isDirectionRough =
    direction !== undefined && speed < STEPS_FOR_DEGREES * step
  return {
    status: 'velocity',
    speed,
    decimals,
    direction,
    isDirectionRough,
  }
}

const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const

export function getCompassPoint(degrees: number): (typeof COMPASS)[number] {
  return COMPASS[Math.round(degrees / 45) % COMPASS.length]
}
