import { describe, expect, it } from 'vitest'
import { getTwoLineLength } from './headerLines'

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
