import { describe, expect, it } from 'vitest'
import { placeMarkerLabel, type MarkerLabelOptions } from './markerLabelPlace'

const plot = { x: 0, y: 0, width: 300, height: 200 }
const label = { x: 107, y: 0, width: 20, height: 16 }
const cover = { x: 50, y: 8, width: 100, height: 26 }

const place = (options: Partial<MarkerLabelOptions> = {}) =>
  placeMarkerLabel({ label, lineX: 100, plot, cover, others: [], ...options })

describe('placeMarkerLabel', () => {
  it('stays where the legend does not lie over it', () => {
    const elsewhere = { ...cover, x: 200 }
    expect(place({ cover: elsewhere })).toEqual({ x: 107, y: 0 })
  })

  it('goes below the legend, at the right of its line', () => {
    expect(place()).toEqual({ x: 104, y: 38 })
  })

  it('goes to the left when the right is taken or outside the plot', () => {
    const name = { x: 110, y: 36, width: 60, height: 20 }
    expect(place({ others: [name] })).toEqual({ x: 76, y: 38 })
    expect(place({ plot: { ...plot, width: 120 } })).toEqual({ x: 76, y: 38 })
  })

  it('goes further down when both sides are taken', () => {
    const name = { x: 60, y: 36, width: 100, height: 20 }
    expect(place({ others: [name] })).toEqual({ x: 104, y: 60 })
  })

  it('goes past the Now line when that is close to its own', () => {
    const now = { x: 106, y: 0, width: 1, height: 200 }
    const narrow = { ...plot, x: 90, width: 210 }
    expect(place({ others: [now], plot: narrow })).toEqual({ x: 110, y: 38 })
    const far = { ...now, x: 120 }
    expect(place({ others: [far], plot: narrow })).toEqual({ x: 124, y: 38 })
  })

  it('goes above a legend at the bottom', () => {
    const low = { ...cover, y: 170 }
    expect(place({ label: { ...label, y: 180 }, cover: low })).toEqual({
      x: 104,
      y: 150,
    })
  })

  it('has no place in a plot that the legend fills', () => {
    expect(place({ cover: plot })).toBeUndefined()
  })
})
