import { describe, expect, it } from 'vite-plus/test'
import { maxLegendHeight, placeSlider } from '@/lib/legend/sliderPlacement'

describe('placeSlider', () => {
  it('leaves the slider when the legend stays below it', () => {
    expect(placeSlider(500, 127, 100)).toBeUndefined()
  })

  it('starts above the legend and keeps its top', () => {
    expect(placeSlider(500, 127, 150)).toEqual({ bottom: 174, track: 153 })
  })

  it('stays on the map above the tallest legend', () => {
    const top = 74 + maxLegendHeight(500, 74, true)
    const { bottom, track } = placeSlider(500, 127, top)!
    expect(track).toBe(100)
    expect(bottom + track + 14).toBeLessThanOrEqual(500)
  })
})

describe('maxLegendHeight', () => {
  it('keeps the legend on the map', () => {
    expect(maxLegendHeight(500, 74, false)).toBe(418)
  })

  it('stays below the controls at the top', () => {
    expect(maxLegendHeight(500, 74, false, 60)).toBe(358)
  })

  it('has a minimum on a very short map', () => {
    expect(maxLegendHeight(100, 74, true)).toBe(60)
  })
})
