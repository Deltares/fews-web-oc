import { describe, expect, it } from 'vitest'
import {
  currentSection,
  sampleSections,
  sectionAt,
  type UiScrollSection,
} from '@/components/ui/scroll-index/sections'

const sections: UiScrollSection[] = [
  { index: 2, label: 'A' },
  { index: 10, label: 'B' },
  { index: 20, label: 'C' },
]

describe('sectionAt', () => {
  it('finds the section of a row', () => {
    expect(sectionAt(sections, 0)).toBe(-1)
    expect(sectionAt(sections, 2)).toBe(0)
    expect(sectionAt(sections, 19)).toBe(1)
    expect(sectionAt(sections, 99)).toBe(2)
  })
})

describe('currentSection', () => {
  it('follows the first row in view', () => {
    const visible = { first: 9, last: 25, atEnd: false }
    expect(currentSection(sections, visible, 2)).toBe(0)
    expect(currentSection(sections, undefined, 2)).toBe(-1)
  })

  it('keeps the section jumped to at the end of the list', () => {
    const visible = { first: 9, last: 25, atEnd: true }
    expect(currentSection(sections, visible, 2)).toBe(2)
    expect(currentSection(sections, visible, null)).toBe(0)
    expect(currentSection(sections, visible, 0)).toBe(0)
    expect(currentSection(sections, visible, 7)).toBe(0)
  })
})

describe('sampleSections', () => {
  it('shows all sections that fit', () => {
    expect(sampleSections(3, 3, -1)).toEqual([0, 1, 2])
    expect(sampleSections(3, 9, 1)).toEqual([0, 1, 2])
    expect(sampleSections(0, 9, -1)).toEqual([])
  })

  it('spreads over the sections and includes the current one', () => {
    expect(sampleSections(10, 4, -1)).toEqual([0, 2, 5, 7])
    expect(sampleSections(10, 4, 9)).toEqual([0, 2, 5, 9])
    expect(sampleSections(10, 0, 4)).toEqual([4])
  })
})
