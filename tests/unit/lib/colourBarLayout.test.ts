import { describe, expect, it } from 'vitest'
import { layoutColourBar } from '@/lib/legend/colourBarLayout'

const texts = ['0', '0.2', '0.8', '1', '1.2', '1.5', '2']

describe('layoutColourBar', () => {
  it('uses the full width and all labels when there is room', () => {
    const layout = layoutColourBar(texts, 8, 600)
    expect(layout.barWidth).toBe(250)
    expect(layout.labels.map((label) => label.text)).toEqual(texts)
    expect(layout.width).toBe(layout.padStart + 250 + layout.padEnd)
  })

  it('shrinks with the available width, down to 130 px', () => {
    expect(layoutColourBar(texts, 8, 216).barWidth).toBe(200)
    expect(layoutColourBar(texts, 8, 0).barWidth).toBe(130)
  })

  it('leaves out labels that collide, but never the first and last', () => {
    const long = ['0.00001', '0.00002', '0.00005', '0.0001', '0.00020']
    const { labels } = layoutColourBar(long, 8, 0)
    expect(labels[0].text).toBe('0.00001')
    expect(labels.at(-1)!.text).toBe('0.00020')
    for (let i = 1; i < labels.length; i++) {
      const gap = labels[i].x - labels[i - 1].x
      expect(gap).toBeGreaterThanOrEqual(7 * 8)
    }
    expect(labels.length).toBeLessThan(long.length)
  })

  it('keeps the end labels inside the padding', () => {
    const layout = layoutColourBar(['-100000.5', '100000.5'], 8, 300)
    expect(layout.labels[0].x).toBeGreaterThanOrEqual((9 * 8) / 2)
    expect(layout.width - layout.labels[1].x).toBeGreaterThanOrEqual(
      (8 * 8) / 2,
    )
  })

  it('handles one value and none', () => {
    expect(layoutColourBar(['1'], 8, 300).labels).toHaveLength(1)
    expect(layoutColourBar([], 8, 300).labels).toEqual([])
  })
})
