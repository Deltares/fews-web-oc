import { describe, expect, it } from 'vite-plus/test'
import {
  hasThresholdUnitRoom,
  isCrowdedPlot,
  isLegendTooHigh,
  isSmallPlot,
  VALUE_LABEL_HEIGHT,
  LOW_PLOT_HEIGHT,
  NARROW_PLOT_WIDTH,
  THRESHOLD_UNITS_WIDTH,
} from './plotSize'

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

describe('hasThresholdUnitRoom', () => {
  it('does not flicker around the limit', () => {
    const limit = THRESHOLD_UNITS_WIDTH
    expect(hasThresholdUnitRoom(limit, true)).toBe(true)
    expect(hasThresholdUnitRoom(limit - 1, true)).toBe(false)
    expect(hasThresholdUnitRoom(limit + 15, false)).toBe(false)
    expect(hasThresholdUnitRoom(limit + 16, false)).toBe(true)
  })
})

describe('isCrowdedPlot', () => {
  const needed = 10 * VALUE_LABEL_HEIGHT

  it('is crowded when the labels do not fit below each other', () => {
    expect(isCrowdedPlot(needed, 10, false)).toBe(false)
    expect(isCrowdedPlot(needed - 1, 10, false)).toBe(true)
    expect(isCrowdedPlot(needed, 11, false)).toBe(true)
    expect(isCrowdedPlot(100, 0, false)).toBe(false)
  })

  it('does not flicker around the limit', () => {
    expect(isCrowdedPlot(needed + 15, 10, true)).toBe(true)
    expect(isCrowdedPlot(needed + 16, 10, true)).toBe(false)
  })
})

describe('isLegendTooHigh', () => {
  it('is when it covers more than a third of a low plot', () => {
    expect(isLegendTooHigh(64, 191, false)).toBe(true)
    expect(isLegendTooHigh(64, 192, false)).toBe(false)
    expect(isLegendTooHigh(96, LOW_PLOT_HEIGHT - 1, false)).toBe(true)
    expect(isLegendTooHigh(96, LOW_PLOT_HEIGHT, false)).toBe(false)
  })

  it('does not flicker around the limit', () => {
    expect(isLegendTooHigh(48, 159, true)).toBe(true)
    expect(isLegendTooHigh(48, 160, true)).toBe(false)
    expect(isLegendTooHigh(96, LOW_PLOT_HEIGHT + 15, true)).toBe(true)
    expect(isLegendTooHigh(96, LOW_PLOT_HEIGHT + 16, true)).toBe(false)
  })
})
