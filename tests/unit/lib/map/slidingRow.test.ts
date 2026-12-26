import { describe, expect, it } from 'vitest'
import { getCutInset } from '@/lib/map/slidingRow'

const items = [
  { start: 0, end: 100 },
  { start: 108, end: 208 },
]

describe('getCutInset', () => {
  it('is nothing when all items fit', () => {
    expect(getCutInset(208, items)).toBe(0)
    expect(getCutInset(400, [])).toBe(0)
  })

  it('is nothing when the end already cuts through an item', () => {
    expect(getCutInset(50, items)).toBe(0)
    expect(getCutInset(150, items)).toBe(0)
  })

  it.each([90, 100, 104, 110, 130])(
    'cuts into the first item when the row ends at %d px',
    (width) => {
      expect(width - getCutInset(width, items)).toBe(76)
    },
  )

  it('cuts into the last item when only its edge is missing', () => {
    expect(200 - getCutInset(200, items)).toBe(184)
  })
})
