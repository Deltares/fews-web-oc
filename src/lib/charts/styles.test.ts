import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  cssStyleFromFewsArea,
  cssStyleFromFewsLine,
  cssStyleFromFewsMarker,
} from './styles'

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

describe('unusable FEWS colours', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each(['', 'notacolor'])('draws "%s" in the text colour', (color) => {
    vi.stubGlobal('CSS', { supports: () => false })
    expect(
      cssStyleFromFewsLine({ color, opaquenessPercentage: 50 }).stroke,
    ).toBe('currentColor')
    expect(cssStyleFromFewsArea({ color }).fill).toBe('currentColor')
    expect(cssStyleFromFewsMarker({ color })).toEqual({
      stroke: 'currentColor',
      fill: 'currentColor',
    })
  })
})
