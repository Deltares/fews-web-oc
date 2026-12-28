import { describe, expect, test } from 'vite-plus/test'
import {
  chosenSize,
  leastMain,
  sidePercentage,
  sizeOfPercentage,
} from '@/components/ui/layout/splitView'

const px = { space: 1000, size: 400, unit: 'px', minMain: 240, minSide: 280 }

describe('sidePercentage', () => {
  test.each([
    ['a size in px', {}, 40],
    ['at most what the main content leaves', { size: 900 }, 76],
    ['at least the least width', { size: 100 }, 28],
    ['the side wins without room for both', { space: 400 }, 70],
    ['never more than the split', { space: 200 }, 100],
    ['a share', { size: 60, unit: '%' }, 60],
    ['a share before measuring', { space: 0, size: 60, unit: '%' }, 60],
  ])('%s', (_name, options, expected) => {
    const all = { ...px, ...options } as Parameters<typeof sidePercentage>[0]
    expect(sidePercentage(all)).toBeCloseTo(expected)
  })
})

test.each([
  ['keeps it when the side has room', 1285, 840],
  ['with the side at its least width', 1120, 840],
  ['gives it up without room for the side', 1119, 240],
])('preferred main content: %s', (_name, space, expected) => {
  const options = { space, minMain: 240, minSide: 280 }
  expect(leastMain({ ...options, preferredMain: 840 })).toBe(expected)
  expect(leastMain(options)).toBe(240)
})

test('only a real size replaces the default', () => {
  expect(chosenSize(420, 300)).toBe(420)
  for (const size of [null, undefined, Number.NaN, 0, -5, '420'])
    expect(chosenSize(size, 300)).toBe(300)
})

test('a percentage goes back to the unit', () => {
  expect(sizeOfPercentage(40.04, { space: 1000, unit: 'px' })).toBe(400)
  expect(sizeOfPercentage(40.123, { space: 1000, unit: '%' })).toBe(40.12)
})
