import { describe, expect, it } from 'vitest'
import { cssStyleFromFewsArea, cssStyleFromFewsLine } from './styles'

describe('FEWS chart styles', () => {
  it('converts hex colours with alpha and keeps named CSS colours valid', () => {
    expect(
      cssStyleFromFewsLine({ color: '#336699', opaquenessPercentage: 50 })
        .stroke,
    ).toBe('rgba(51, 102, 153, 0.5)')
    expect(cssStyleFromFewsLine({ color: '#369' }).stroke).toBe(
      'rgba(51, 102, 153, 1)',
    )
    expect(cssStyleFromFewsLine({ color: 'black' }).stroke).toBe('black')
    expect(cssStyleFromFewsArea({ color: 'blue' }).fill).toBe('blue')
    expect(
      cssStyleFromFewsArea({ color: 'blue', opaquenessPercentage: 50 }).fill,
    ).toBe('color-mix(in srgb, blue 50%, transparent)')
  })
})
