import { describe, expect, it } from 'vite-plus/test'
import { getMoveBefore } from './useTimeLabelsBesideCorner'

describe('getMoveBefore', () => {
  it('ends a label before the button', () => {
    // Its line is at 100, at its right
    expect(getMoveBefore(90, { left: 70, right: 97 }, [100], [])).toBe(-10)
  })

  it('goes over to the other side of its line', () => {
    const label = { left: 73, right: 100 }
    expect(getMoveBefore(90, label, [70], [])).toBe(-33)
  })

  it('makes way for a label that has its place', () => {
    const now = { left: 60, right: 87 }
    expect(getMoveBefore(90, { left: 80, right: 95 }, [], [now])).toBe(-38)
  })

  it('has no place too far from its line', () => {
    const now = { left: 40, right: 87 }
    expect(
      getMoveBefore(90, { left: 80, right: 95 }, [], [now]),
    ).toBeUndefined()
  })

  it('can go farther, past the line of T0', () => {
    const now = { left: 73, right: 100 }
    expect(getMoveBefore(90, now, [70, 45], [])).toBeUndefined()
    expect(getMoveBefore(90, now, [70, 45], [], 80)).toBe(-58)
  })
})
