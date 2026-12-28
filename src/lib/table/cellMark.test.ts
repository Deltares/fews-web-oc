import { describe, expect, it } from 'vite-plus/test'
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
  it('is true when the event names a user', () => {
    expect(isEditedCell({ user: 'me' })).toBe(true)
    expect(isEditedCell({})).toBe(false)
    expect(isEditedCell({ user: ' ' })).toBe(false)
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

  it.each(['ORIGINAL', 'COMPLETED', 'CORRECTED'] as const)(
    'gives a cell without a value no mark, with a flag that is %s',
    (flagOrigin) => {
      for (const flagQuality of ['UNRELIABLE', 'DOUBTFUL'] as const) {
        expect(
          getCellMarkShape({ y: null, flagQuality, flagOrigin }),
        ).toBeUndefined()
      }
    },
  )

  it('gives a cell without a value no mark with a user or a comment', () => {
    expect(
      getCellMarkShape({ y: null, flagQuality: 'UNRELIABLE', user: 'me' }),
    ).toBeUndefined()
    expect(
      getCellMarkShape({
        y: null,
        flagQuality: 'DOUBTFUL',
        comment: 'sensor replaced',
      }),
    ).toBeUndefined()
  })

  it.each(['ORIGINAL', 'COMPLETED', 'CORRECTED'] as const)(
    'keeps the mark of a value with a flag that is %s',
    (flagOrigin) => {
      expect(
        getCellMarkShape({ y: 1, flagQuality: 'UNRELIABLE', flagOrigin }),
      ).toBe('diamond')
      expect(
        getCellMarkShape({ y: 1, flagQuality: 'DOUBTFUL', flagOrigin }),
      ).toBe('triangle')
    },
  )
})
