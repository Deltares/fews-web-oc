import { describe, expect, it } from 'vite-plus/test'
import { fromToggleValue, toToggleValue } from '@/components/ui/button/toggle'
import { progressPercent } from '@/components/ui/progress/progress'
import { chipColorStyle } from '@/components/ui/chip/chip'

describe('toggle group v-model', () => {
  it('maps one value or null to the list of ui-sdk.dev', () => {
    expect(toToggleValue('map')).toEqual(['map'])
    expect(toToggleValue(null)).toEqual([])
    expect(toToggleValue(undefined)).toEqual([])
    expect(toToggleValue(['a', 'b'])).toEqual(['a', 'b'])
  })

  it('maps the list back to one value, or a list with multiple', () => {
    expect(fromToggleValue(['chart'], false)).toBe('chart')
    expect(fromToggleValue([], false)).toBeNull()
    expect(fromToggleValue(['a', 'b'], true)).toEqual(['a', 'b'])
    expect(fromToggleValue([], true)).toEqual([])
  })
})

describe('progressPercent', () => {
  it('is null while indeterminate', () => {
    expect(progressPercent(null)).toBeNull()
    expect(progressPercent(undefined)).toBeNull()
    expect(progressPercent(Number.NaN)).toBeNull()
  })

  it('clamps to 0–100', () => {
    expect(progressPercent(-5)).toBe(0)
    expect(progressPercent(42)).toBe(42)
    expect(progressPercent(150)).toBe(100)
  })
})

describe('chipColorStyle', () => {
  it('uses the token and its on-colour', () => {
    expect(chipColorStyle('error')).toEqual({
      '--ui-chip-color': 'var(--ui-error)',
      '--ui-chip-on-color': 'var(--ui-on-error)',
    })
  })

  it('takes any CSS colour with white text on it', () => {
    expect(chipColorStyle('#e91e63')).toEqual({
      '--ui-chip-color': '#e91e63',
      '--ui-chip-on-color': expect.stringMatching(/^oklch\(from \S+ clamp/),
    })
  })
})
