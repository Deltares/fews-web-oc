import { describe, expect, it } from 'vite-plus/test'
import { describeLimits } from '@/lib/whatif/utils'

describe('describeLimits', () => {
  it.each([
    [0, 10, 'Min: 0, Max: 10'],
    [0, undefined, 'Min: 0'],
    [undefined, 10, 'Max: 10'],
    [undefined, undefined, undefined],
  ])('describes %s to %s as %s', (min, max, expected) => {
    expect(describeLimits(min, max)).toBe(expected)
  })
})
