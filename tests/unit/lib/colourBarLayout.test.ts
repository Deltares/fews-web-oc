import { describe, expect, it } from 'vite-plus/test'
import {
  colourStops,
  layoutColourBar,
  minLegendWidth,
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

  it('never gives different values the same label', () => {
    const close = [1000.001, 1000.002, 1000.003, 1000.004]
    for (const available of [100, 190, 300]) {
      const labels = shown(layoutColourBar(close, measure, available))
      expect(labels[0]).toBe('1000.001')
      expect(labels.at(-1)).toBe('1000.004')
    }
  })

  it('tells the width needed for the values as they are', () => {
    const close = [1000.001, 1000.004]
    const width = minLegendWidth(close, measure)
    expect(shown(layoutColourBar(close, measure, width))).toEqual(
      close.map(String),
    )
    expect(width).toBeGreaterThan(minLegendWidth([0, 1], measure))
  })

  it('handles one value and none', () => {
    expect(layoutColourBar([1], measure, 300).labels).toHaveLength(1)
    expect(layoutColourBar([], measure, 300).labels).toEqual([])
  })
})

describe('labels of a scale with 11 values', () => {
  const steps = (step: number) =>
    Array.from({ length: 11 }, (_, i) => Math.round(i * step * 1000) / 1000)

  it.each([
    ['knots', steps(6), [0, 12, 24, 36, 48, 60]],
    [
      'm/s',
      [
        0, 3.087, 6.173, 9.26, 12.347, 15.433, 18.52, 21.607, 24.693, 27.78,
        30.867,
      ],
      [0, 6.173, 12.347, 18.52, 24.693, 30.867],
    ],
    [
      'a changed range',
      [0, 10, 20, 30, 40, 50.001, 60.001, 70.001, 80.001, 90.001, 100.001],
      [0, 20, 40, 60.001, 80.001, 100.001],
    ],
    [
      'rainfall',
      [0, 1, 2, 5, 10, 15, 20, 25, 30, 40, 50],
      [0, 2, 10, 20, 30, 50],
    ],
  ])('keeps the labels of %s', (_, scale, expected) => {
    const labels = shown(layoutColourBar(scale, measure, 600))
    expect(labels).toEqual(expect.arrayContaining(expected.map(String)))
    expect(labels.at(-1)).toBe(String(scale.at(-1)))
  })
})

describe('labels at a regular step', () => {
  // Labels of 40 px, on a bar of 250 px
  const scale = (n: number) => Array.from({ length: n }, (_, i) => 100000 + i)
  const indices = (n: number) =>
    shown(layoutColourBar(scale(n), measure, 600)).map(
      (v) => Number(v) - 100000,
    )

  it.each([
    [6, [0, 1, 2, 3, 4, 5]],
    // Every other value would not end on the last: 0, 2, 4, 6
    [7, [0, 2, 4, 6]],
    [8, [0, 2, 4, 7]],
    [11, [0, 2, 4, 6, 8, 10]],
    [12, [0, 2, 4, 6, 8, 11]],
    [24, [0, 4, 8, 12, 16, 23]],
  ])('picks from %i values', (n, expected) => {
    expect(indices(n)).toEqual(expected)
  })

  it('prefers a step that ends on the last value at the cost of one label', () => {
    // Step 2 gives 0, 2, 4, 6, 9; step 3 gives 0, 3, 6, 9
    expect(indices(10)).toEqual([0, 3, 6, 9])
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
