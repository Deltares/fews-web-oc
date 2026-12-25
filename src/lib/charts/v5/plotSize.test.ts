import { describe, expect, it } from 'vitest'
import { isSmallPlot, LOW_PLOT_HEIGHT, NARROW_PLOT_WIDTH } from './plotSize'

const size = (width: number, height: number) => ({ width, height })

describe('isSmallPlot', () => {
  it('is small when it is low or narrow', () => {
    const [w, h] = [NARROW_PLOT_WIDTH, LOW_PLOT_HEIGHT]
    expect(isSmallPlot(size(w, h), false)).toBe(false)
    expect(isSmallPlot(size(w - 1, h), false)).toBe(true)
    expect(isSmallPlot(size(w, h - 1), false)).toBe(true)
  })

  it('does not flicker around the limit', () => {
    const [w, h] = [NARROW_PLOT_WIDTH + 100, LOW_PLOT_HEIGHT]
    expect(isSmallPlot(size(w, h + 15), true)).toBe(true)
    expect(isSmallPlot(size(w, h + 16), true)).toBe(false)
  })
})
