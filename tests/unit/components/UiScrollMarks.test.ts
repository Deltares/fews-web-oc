import { describe, expect, it } from 'vitest'
import {
  placeMarks,
  sectionAt,
  type UiScrollSection,
} from '@/components/ui/scroll-marks/marks'

const section = (index: number, priority?: number): UiScrollSection => ({
  id: `row-${index}`,
  index,
  label: `${index}`,
  priority,
})
const sections = [0, 50, 52, 90].map((index) => section(index))
const list = { size: 1000, offsetOf: (index: number) => index * 10 }

describe('placeMarks', () => {
  it('puts the marks at their share of the scrollbar, none at the top', () => {
    expect(
      placeMarks(sections, list, 200, 4).map(({ index, top }) => [index, top]),
    ).toEqual([
      [50, 100],
      [52, 104],
      [90, 180],
    ])
  })

  it('leaves out marks too close to another', () => {
    const kept = (gap: number, keep?: string) =>
      placeMarks(sections, list, 200, gap, keep).map(({ index }) => index)
    expect(kept(8)).toEqual([50, 90])
    expect(kept(8, 'row-52')).toEqual([52, 90])
    expect(kept(150, 'row-52')).toEqual([52])
    expect(kept(8, 'gone')).toEqual([50, 90])
  })

  it('places marks with a higher priority first', () => {
    const days = [10, 11, 12, 13, 14].map((i) => section(i, i === 12 ? 1 : 0))
    expect(placeMarks(days, list, 200, 4).map(({ index }) => index)).toEqual([
      10, 12, 14,
    ])
    expect(placeMarks(days, list, 200, 6).map(({ index }) => index)).toEqual([
      12,
    ])
  })

  it('has no marks when there is nothing to scroll', () => {
    expect(placeMarks(sections, list, 1000, 8)).toEqual([])
    expect(placeMarks(sections, list, 0, 8)).toEqual([])
  })
})

describe('sectionAt', () => {
  it('finds the section at the top of the view', () => {
    expect(sectionAt(sections, list, 0)?.index).toBe(0)
    expect(sectionAt(sections, list, 498)?.index).toBe(0)
    expect(sectionAt(sections, list, 499.5)?.index).toBe(50)
    expect(sectionAt(sections, list, 9999)?.index).toBe(90)
    expect(sectionAt([], list, 0)).toBeUndefined()
  })
})
