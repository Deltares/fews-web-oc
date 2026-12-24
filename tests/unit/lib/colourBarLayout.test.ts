import { describe, expect, it } from 'vitest'
import {
  colourStops,
  elevationSliderStyle,
  layoutColourBar,
} from '@/lib/legend/colourBarLayout'

const values = [0, 0.2, 0.8, 1, 1.2, 1.5, 2]
/** About the width of the label font */
const measure = (text: string) => text.length * 6.6
const shown = (layout: ReturnType<typeof layoutColourBar>) =>
  layout.labels.map((label) => label.text)

describe('layoutColourBar', () => {
  it('uses the full width and all labels when there is room', () => {
    const layout = layoutColourBar(values, measure, 600)
    expect(layout.barWidth).toBe(250)
    expect(shown(layout)).toEqual(values.map(String))
    expect(layout.width).toBe(layout.padStart + 250 + layout.padEnd)
  })

  it.each([
    [[0, 6.173, 12.347, 18.52, 24.693, 30.867]],
    [[0, 20, 40, 60.001, 80.001, 100.001]],
  ])('shows all of %j at full width', (set) => {
    expect(shown(layoutColourBar(set, measure, 600))).toEqual(set.map(String))
  })

  it('shrinks with the available width, down to 130 px', () => {
    const { padStart, padEnd } = layoutColourBar(values, measure, 600)
    const available = 200 + padStart + padEnd
    expect(layoutColourBar(values, measure, available).barWidth).toBe(200)
    expect(layoutColourBar(values, measure, 0).barWidth).toBe(130)
  })

  it('leaves out labels that collide, but never the first and last', () => {
    const long = [0.00001, 0.00002, 0.00005, 0.0001, 0.0002]
    const layout = layoutColourBar(long, measure, 180)
    expect(shown(layout)[0]).toBe('0.00001')
    expect(shown(layout).at(-1)).toBe('0.0002')
    expect(layout.labels.length).toBeLessThan(long.length)
  })

  it('rounds values only when the first and last do not fit', () => {
    const noisy = [0.10000000000000003, 0.20000000000000004]
    expect(shown(layoutColourBar(noisy, measure, 600))).toEqual(
      noisy.map(String),
    )
    const layout = layoutColourBar(noisy, measure, 190)
    expect(shown(layout)).toEqual(['0.1', '0.2'])
    expect(layout.width).toBeLessThanOrEqual(190)
  })

  it('handles one value and none', () => {
    expect(layoutColourBar([1], measure, 300).labels).toHaveLength(1)
    expect(layoutColourBar([], measure, 300).labels).toEqual([])
  })
})

describe('colourStops', () => {
  const entry = (lowerValue: number, color: string) => ({ lowerValue, color })

  it('makes a hard step of a repeated value, shown once', () => {
    const { values, stops } = colourStops([
      entry(0, 'a'),
      entry(1, 'b'),
      entry(1, 'c'),
      entry(2, 'd'),
    ])
    expect(values).toEqual([0, 1, 2])
    expect(stops.map((stop) => stop.offset)).toEqual([0, 0.5, 0.5, 1])
  })

  it('handles one value', () => {
    expect(colourStops([entry(1, 'a')]).stops[0].offset).toBe(0)
  })
})

describe('elevationSliderStyle', () => {
  it('leaves the slider when the legend is not below it', () => {
    expect(elevationSliderStyle('87px', '32px', 0)).toEqual({ bottom: '87px' })
  })

  it('starts the slider above the legend', () => {
    expect(elevationSliderStyle('87px', '32px', 90).bottom).toBe(
      'calc(87px + max(0px, 32px + 90px - (87px)))',
    )
  })
})
