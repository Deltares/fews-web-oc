import { describe, expect, it } from 'vite-plus/test'
import { getShiftToFit } from './useWholeEdgeLabels'

describe('getShiftToFit', () => {
  it('leaves a label that is whole', () => {
    expect(getShiftToFit({ left: 60, right: 100 }, undefined, 100)).toBe(0)
  })

  it('moves a label back that goes on over the edge', () => {
    const before = { left: 0, right: 40 }
    expect(getShiftToFit({ left: 60, right: 110 }, before, 100)).toBe(-10)
    expect(getShiftToFit({ left: 60, right: 110 }, undefined, 100)).toBe(-10)
  })

  it('has no place for one that would touch the label before it', () => {
    const before = { left: 0, right: 50 }
    expect(getShiftToFit({ left: 60, right: 110 }, before, 100)).toBeUndefined()
  })
})
