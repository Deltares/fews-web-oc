import { describe, expect, it } from 'vitest'
import { placeMarks } from '@/components/ui/scroll-marks/marks'

const sections = [0, 50, 52, 90].map((index) => ({ index, label: `${index}` }))
const list = { size: 1000, offsetOf: (index: number) => index * 10 }
const tops = (height: number, gap: number) =>
  placeMarks(sections, list, height, gap).map(({ index, top }) => [index, top])

describe('placeMarks', () => {
  it('puts the marks at their share of the scrollbar', () => {
    expect(tops(200, 4)).toEqual([
      [0, 0],
      [50, 100],
      [52, 104],
      [90, 180],
    ])
  })

  it('leaves out marks too close to the one before', () => {
    expect(tops(200, 8).map(([index]) => index)).toEqual([0, 50, 90])
  })

  it('always keeps one mark, in place of those too close to it', () => {
    const kept = (gap: number, keep: string) =>
      placeMarks(sections, list, 200, gap, keep).map(({ index }) => index)
    expect(kept(8, '52')).toEqual([0, 52, 90])
    expect(kept(150, '52')).toEqual([52])
    expect(kept(8, 'gone')).toEqual([0, 50, 90])
  })

  it('has no marks when there is nothing to scroll', () => {
    expect(tops(1000, 8)).toEqual([])
    expect(tops(0, 8)).toEqual([])
  })
})
