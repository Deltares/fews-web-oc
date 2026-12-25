import { describe, expect, it } from 'vitest'
import { getBreakParts, getTwoLineLength } from './headerLines'

describe('getTwoLineLength', () => {
  it('is the longest of two lines that are broken where they are shortest', () => {
    // "Chlorophyll-a Middle" / "Channel North [mg/l]"
    expect(getTwoLineLength('Chlorophyll-a Middle Channel North [mg/l]')).toBe(
      20,
    )
  })

  it('is the length of a single word', () => {
    expect(getTwoLineLength('Turbidity')).toBe(9)
  })

  it('never breaks a word', () => {
    expect(getTwoLineLength('A Extraordinarily')).toBe(15)
  })

  it('is 0 without text', () => {
    expect(getTwoLineLength('  ')).toBe(0)
  })
})

describe('getBreakParts', () => {
  it('ends a part after an underscore, a hyphen, a dot and a slash', () => {
    expect(getBreakParts('FLOW_WEIR-NORTH.A/B')).toEqual([
      'FLOW_',
      'WEIR-',
      'NORTH.',
      'A/',
      'B',
    ])
  })

  it('gives the text again when its parts are joined', () => {
    for (const text of ['', 'Level', 'a__b_', '_a', 'Level North [m]']) {
      expect(getBreakParts(text).join('')).toBe(text)
    }
  })

  it('has no empty part at the end', () => {
    expect(getBreakParts('FLOW_')).toEqual(['FLOW_'])
  })
})
