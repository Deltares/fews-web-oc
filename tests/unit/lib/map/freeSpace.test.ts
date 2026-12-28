import { describe, expect, it } from 'vite-plus/test'
import { getSmallestShift } from '@/lib/map/freeSpace'

const size = { width: 800, height: 600 }
const everywhere = () => true
/** A panel covers the right half */
const leftOfPanel = (x: number) => x < 400

const boxAt = (x: number, y: number, half = 16) => ({
  left: x - half,
  right: x + half,
  top: y - half,
  bottom: y + half,
})

describe('getSmallestShift', () => {
  it('does not move what can be seen', () => {
    expect(getSmallestShift(boxAt(300, 300), size, everywhere)).toEqual({
      x: 0,
      y: 0,
    })
  })

  it('moves only along the axis that needs it', () => {
    expect(getSmallestShift(boxAt(-100, 300), size, everywhere)).toEqual({
      x: 116,
      y: 0,
    })
  })

  it('moves out from behind a panel, no further than needed', () => {
    const shift = getSmallestShift(boxAt(500, 300), size, leftOfPanel)!
    expect(shift.y).toBe(0)
    expect(500 + shift.x + 16).toBeLessThanOrEqual(400)
    expect(500 + shift.x + 16).toBeGreaterThan(360)
  })

  it('brings what is far away just inside', () => {
    expect(getSmallestShift(boxAt(5000, -900), size, everywhere)).toEqual({
      x: 784 - 5000,
      y: 916,
    })
  })

  it('shows the middle of what is larger than the free space', () => {
    const shift = getSmallestShift(boxAt(700, 300, 1000), size, leftOfPanel)!
    expect(700 + shift.x).toBeLessThan(400)
  })

  it('has no answer when all is covered', () => {
    expect(getSmallestShift(boxAt(300, 300), size, () => false)).toBeUndefined()
  })
})
