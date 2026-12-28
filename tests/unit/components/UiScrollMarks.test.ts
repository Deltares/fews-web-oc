import { describe, expect, it } from 'vite-plus/test'
import {
  marksInView,
  pickMarks,
  sectionAfter,
  sectionAt,
  sectionBefore,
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

const indexes = (marks: readonly UiScrollSection[]) =>
  marks.map(({ index }) => index)

describe('pickMarks', () => {
  it('has a mark for every section when they fit', () => {
    expect(indexes(pickMarks(sections, 4))).toEqual([0, 50, 52, 90])
  })

  it('spreads the marks when not all fit', () => {
    const days = Array.from({ length: 10 }, (_, i) => section(i))
    expect(indexes(pickMarks(days, 5))).toEqual([0, 2, 4, 6, 8])
    expect(indexes(pickMarks(days, 0))).toEqual([])
  })

  it('picks the mark to keep first, then those with a higher priority', () => {
    const days = Array.from({ length: 10 }, (_, i) =>
      section(i, i % 4 === 3 ? 1 : 0),
    )
    expect(indexes(pickMarks(days, 2))).toEqual([3, 7])
    expect(indexes(pickMarks(days, 3))).toEqual([0, 3, 7])
    expect(indexes(pickMarks(days, 3, 'row-9'))).toEqual([3, 7, 9])
    expect(indexes(pickMarks(days, 1, 'row-9'))).toEqual([9])
    expect(indexes(pickMarks(days, 2, 'gone'))).toEqual([3, 7])
  })
})

describe('marksInView', () => {
  it('has the marks of which a part is in view, up to the next', () => {
    const inView = (scrollTop: number) => [
      ...marksInView(sections, list, scrollTop, 200),
    ]
    expect(inView(0)).toEqual(['row-0'])
    expect(inView(310)).toEqual(['row-0', 'row-50'])
    expect(inView(500)).toEqual(['row-50', 'row-52'])
    expect(inView(800)).toEqual(['row-52', 'row-90'])
  })
})

describe('sectionBefore and sectionAfter', () => {
  it('finds the start of a section nearest to the top of the view', () => {
    const around = (scrollTop: number) => [
      sectionBefore(sections, list, scrollTop)?.index,
      sectionAfter(sections, list, scrollTop)?.index,
    ]
    expect(around(0)).toEqual([undefined, 50])
    expect(around(499.5)).toEqual([0, 52])
    expect(around(510)).toEqual([50, 52])
    expect(around(950)).toEqual([90, undefined])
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
