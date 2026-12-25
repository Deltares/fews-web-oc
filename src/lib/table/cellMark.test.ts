import { describe, expect, it } from 'vitest'
import { getCellMarkShape, hasCellValue, isEditedCell } from './cellMark'

describe('hasCellValue', () => {
  it('is true for numbers, also zero', () => {
    expect(hasCellValue({ y: 0 })).toBe(true)
    expect(hasCellValue({ y: -1.5 })).toBe(true)
  })

  it('is false for a missing value', () => {
    expect(hasCellValue({ y: null })).toBe(false)
    expect(hasCellValue({})).toBe(false)
    expect(hasCellValue({ y: Number.NaN })).toBe(false)
  })
})

describe('isEditedCell', () => {
  it('follows the origin of the flag and the user', () => {
    expect(isEditedCell({ flagOrigin: 'ORIGINAL' })).toBe(false)
    expect(isEditedCell({})).toBe(false)
    expect(isEditedCell({ flagOrigin: 'CORRECTED' })).toBe(true)
    expect(isEditedCell({ flagOrigin: 'COMPLETED' })).toBe(true)
    expect(isEditedCell({ flagOrigin: 'ORIGINAL', user: 'me' })).toBe(true)
  })
})

describe('getCellMarkShape', () => {
  it('gives a value a shape per quality', () => {
    expect(getCellMarkShape({ y: 1, flagQuality: 'RELIABLE' })).toBeUndefined()
    expect(getCellMarkShape({ y: 1, flagQuality: 'DOUBTFUL' })).toBe('triangle')
    expect(getCellMarkShape({ y: 1, flagQuality: 'UNRELIABLE' })).toBe(
      'diamond',
    )
    expect(getCellMarkShape({ y: 1 })).toBeUndefined()
  })

  it('keeps the dot of an accumulation reset', () => {
    expect(
      getCellMarkShape({
        y: 1,
        flagQuality: 'RELIABLE',
        flagEdit: 'Accumulation Reset',
      }),
    ).toBe('circle')
  })

  it('gives a cell without a value no mark', () => {
    expect(
      getCellMarkShape({
        y: null,
        flagQuality: 'UNRELIABLE',
        flagOrigin: 'ORIGINAL',
      }),
    ).toBeUndefined()
  })

  it('keeps the mark of a missing value that was edited or has a comment', () => {
    expect(
      getCellMarkShape({
        y: null,
        flagQuality: 'UNRELIABLE',
        flagOrigin: 'CORRECTED',
      }),
    ).toBe('diamond')
    expect(
      getCellMarkShape({
        y: null,
        flagQuality: 'DOUBTFUL',
        flagOrigin: 'ORIGINAL',
        comment: 'sensor replaced',
      }),
    ).toBe('triangle')
  })
})
