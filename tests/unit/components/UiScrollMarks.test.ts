import { describe, expect, it } from 'vite-plus/test'
import {
  markAt,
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

describe('pickMarks with places', () => {
  const place = (index: number, first = false): UiScrollSection => ({
    ...section(index),
    id: `place-${index}`,
    place: { rows: 1, first },
  })
  const days = [section(0), section(10), section(20)]
  // Two places that go first and three that do not, between three days
  const all = [
    days[0],
    place(1),
    place(2, true),
    days[1],
    place(11),
    place(12, true),
    days[2],
    place(21),
  ]

  it('takes all sections and places when they fit', () => {
    expect(indexes(pickMarks(all, 8))).toEqual([0, 1, 2, 10, 11, 12, 20, 21])
  })

  it('takes the first places, then sections, then others from the top', () => {
    expect(indexes(pickMarks(all, 7))).toEqual([0, 1, 2, 10, 11, 12, 20])
    expect(indexes(pickMarks(all, 5))).toEqual([0, 2, 10, 12, 20])
    expect(indexes(pickMarks(all, 4))).toEqual([0, 2, 10, 12])
    expect(indexes(pickMarks(all, 2))).toEqual([2, 12])
  })

  it('keeps the sections and fills up with first places from the top', () => {
    expect(indexes(pickMarks(all, 1))).toEqual([0])
    // Five that go first
    const more = [22, 23, 24].map((index) => place(index, true))
    const crowded = [...all, ...more]
    expect(indexes(pickMarks(crowded, 3))).toEqual([0, 10, 20])
    expect(indexes(pickMarks(crowded, 4))).toEqual([0, 2, 10, 20])
    expect(indexes(pickMarks(crowded, 4, 'place-24'))).toEqual([0, 10, 20, 24])
  })

  it('has a day and its newest errors when the errors do not all fit', () => {
    const errors = Array.from({ length: 36 }, (_, i) => place(i + 1, true))
    const picked = indexes(pickMarks([section(0), ...errors], 35))
    expect(picked).toEqual(Array.from({ length: 35 }, (_, i) => i))
  })
})

describe('a place in a section', () => {
  const marks: UiScrollSection[] = [
    section(0),
    { ...section(20), id: 'place', place: { rows: 5 } },
    section(50),
  ]
  // As a list does, offsetOf gives 0 past the last row
  const rows = {
    size: 600,
    offsetOf: (index: number) => (index < 60 ? index * 10 : 0),
  }

  it('is in view while its rows are, its section up to the next', () => {
    const inView = (scrollTop: number) => [
      ...marksInView(marks, rows, scrollTop, 100),
    ]
    expect(inView(0)).toEqual(['row-0'])
    expect(inView(150)).toEqual(['row-0', 'place'])
    expect(inView(300)).toEqual(['row-0'])
    expect(inView(450)).toEqual(['row-0', 'row-50'])
  })

  it('is the mark at the top of the view only while its rows are', () => {
    expect(markAt(marks, rows, 200)?.id).toBe('place')
    expect(markAt(marks, rows, 250)?.id).toBe('row-0')
    expect(markAt(marks, rows, 500)?.id).toBe('row-50')
    const last: UiScrollSection = { ...section(55), place: { rows: 5 } }
    expect(markAt([...marks, last], rows, 590)?.id).toBe('row-55')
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
