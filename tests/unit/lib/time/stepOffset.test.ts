import { describe, expect, it } from 'vitest'
import { formatStepOffset, getStepOffsetWidths } from '@/lib/time/stepOffset'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

describe('the difference of a step with now', () => {
  it('says later or earlier', () => {
    expect(formatStepOffset(28 * MINUTE, HOUR)).toBe('(+28 min)')
    expect(formatStepOffset(-32 * MINUTE, HOUR)).toBe('(-32 min)')
    expect(formatStepOffset(-3 * 24 * HOUR, HOUR)).toBe('(-3 d)')
  })

  it('is quiet up to a minute', () => {
    expect(formatStepOffset(MINUTE, 5 * MINUTE)).toBeUndefined()
    expect(formatStepOffset(2 * MINUTE, 5 * MINUTE)).toBe('(+2 min)')
  })

  it('is quiet for less than a tenth of the step', () => {
    expect(formatStepOffset(5 * MINUTE, HOUR)).toBeUndefined()
    expect(formatStepOffset(-6 * MINUTE, HOUR)).toBe('(-6 min)')
    expect(formatStepOffset(2 * HOUR, 24 * HOUR)).toBeUndefined()
  })

  it('has widths for what the nearest step can differ', () => {
    expect(getStepOffsetWidths(2 * MINUTE)).toEqual([])
    expect(getStepOffsetWidths(HOUR)).toContain('(+30 min)')
    expect(getStepOffsetWidths(24 * HOUR)).toEqual([
      '(+59 min)',
      '(+5 h 59 min)',
      '(+12 h)',
    ])
  })
})
