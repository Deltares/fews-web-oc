import { describe, expect, it } from 'vite-plus/test'
import { formatStepOffset, getStepOffsetWidths } from '@/lib/time/stepOffset'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

describe('the difference of a step with now', () => {
  it('says later or earlier', () => {
    expect(formatStepOffset(28 * MINUTE, HOUR)).toBe('(+28 min)')
    expect(formatStepOffset(-32 * MINUTE, HOUR)).toBe('(-32 min)')
    expect(formatStepOffset(-3 * 24 * HOUR, HOUR)).toBe('(-3 d)')
  })

  it('is quiet up to 5 minutes', () => {
    expect(formatStepOffset(2 * MINUTE, 5 * MINUTE)).toBeUndefined()
    expect(formatStepOffset(-5 * MINUTE, 5 * MINUTE)).toBeUndefined()
    expect(formatStepOffset(-5 * MINUTE, 10 * MINUTE)).toBeUndefined()
    expect(formatStepOffset(5 * MINUTE, HOUR)).toBeUndefined()
  })

  it('says that data of a short step runs behind', () => {
    expect(formatStepOffset(-12 * MINUTE, 5 * MINUTE)).toBe('(-12 min)')
    expect(formatStepOffset(-6 * MINUTE, 5 * MINUTE)).toBe('(-6 min)')
  })

  it('is quiet up to a tenth of the step', () => {
    expect(formatStepOffset(-6 * MINUTE, HOUR)).toBeUndefined()
    expect(formatStepOffset(-7 * MINUTE, HOUR)).toBe('(-7 min)')
    expect(formatStepOffset(2 * HOUR, 24 * HOUR)).toBeUndefined()
  })

  it('always has a width in minutes, for data that runs behind', () => {
    expect(getStepOffsetWidths(0)).toEqual(['(+59 min)'])
    expect(getStepOffsetWidths(5 * MINUTE)).toEqual(['(+59 min)'])
    expect(getStepOffsetWidths(HOUR)).toEqual(['(+59 min)'])
  })

  it('has widths for half of a long step', () => {
    expect(getStepOffsetWidths(3 * HOUR)).toContain('(+1 h 30 min)')
    expect(getStepOffsetWidths(24 * HOUR)).toEqual([
      '(+59 min)',
      '(+5 h 59 min)',
      '(+12 h)',
    ])
  })
})
