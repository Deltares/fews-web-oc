import { describe, expect, it } from 'vite-plus/test'
import { findCurrentEvent, getDataAlong } from './currentEvent'

type Values = [position: number, value: number | null][]

const events = (values: Values) =>
  values.map(([x, y]) => ({ x, y, flag: '0' as const }))
const regular: Values = [
  [0, 1],
  [10, 2],
  [20, 3],
  [30, null],
  [40, 5],
  [50, 6],
]

describe('findCurrentEvent', () => {
  const current = (values: Values, position: number) =>
    findCurrentEvent(events(values), position)?.y

  it('is the nearest one, and the earlier one halfway', () => {
    expect(current(regular, 10)).toBe(2)
    expect(current(regular, 14)).toBe(2)
    expect(current(regular, 15)).toBe(2)
    expect(current(regular, 16)).toBe(3)
  })

  it('is none where the nearest one has no value', () => {
    expect(current(regular, 24)).toBe(3)
    expect(current(regular, 26)).toBeUndefined()
    expect(current(regular, 30)).toBeUndefined()
    expect(current(regular, 34)).toBeUndefined()
    expect(current(regular, 36)).toBe(5)
  })

  it('is none outside the data', () => {
    expect(current(regular, -1)).toBeUndefined()
    expect(current(regular, 51)).toBeUndefined()
    expect(current([], 0)).toBeUndefined()
  })

  it('counts for half a step beside values that are left out', () => {
    const values = regular.filter(([position]) => position !== 30)
    expect(current(values, 25)).toBe(3)
    expect(current(values, 26)).toBeUndefined()
    expect(current(values, 35)).toBe(5)
  })

  it('has no gaps in values without a usual step', () => {
    const values: Values = [
      [0, 1],
      [1, 2],
      [30, 3],
      [70, 4],
    ]
    expect(current(values, 14)).toBe(2)
    expect(current(values, 45)).toBe(3)
  })
})

describe('getDataAlong', () => {
  it('puts the values of a profile in order of their height', () => {
    const profile = events([
      [7, 20],
      [8, null],
      [5, 10],
    ])
    const data = getDataAlong(profile, 'y')
    expect(data.map(({ x, y }) => [x, y])).toEqual([
      [10, 5],
      [20, 7],
    ])
    // The same one each time, as others remember what they know of it
    expect(getDataAlong(profile, 'y')).toBe(data)
    expect(getDataAlong(profile, 'x').map(({ x }) => x)).toEqual([5, 7])
  })
})
