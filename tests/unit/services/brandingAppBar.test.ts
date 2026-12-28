import { describe, expect, it } from 'vite-plus/test'
import {
  appBarCss,
  dimmedOnAppBar,
  generateAppBarPalette,
  hasAppBarPalette,
  isDarkBackground,
  isIconVisibleOnAppBar,
} from '@/services/useBranding/appBar'
import {
  contrastRatio,
  generateBrandPalette,
  MIN_CONTRAST,
} from '@/services/useBranding/palette'

const brand = generateBrandPalette({ primary: { light: '#0b6e4f' } })
const noBrand = generateBrandPalette({})

describe('generateAppBarPalette', () => {
  it('is empty without an app bar', () => {
    const palette = generateAppBarPalette(undefined, brand)
    expect(palette).toEqual({ warnings: [] })
    expect(hasAppBarPalette(palette)).toBe(false)
  })

  it('uses one colour in both themes, with white text on a dark bar', () => {
    expect(
      generateAppBarPalette({ color: { light: '#0B6' } }, noBrand),
    ).toEqual({
      light: { background: '#00bb66', text: '#000000' },
      dark: { background: '#00bb66', text: '#000000' },
      image: undefined,
      warnings: [],
    })
    expect(
      generateAppBarPalette({ color: { light: '#080c80' } }, noBrand).light,
    ).toEqual({ background: '#080c80', text: '#ffffff' })
  })

  it('has black text on a light bar', () => {
    const palette = generateAppBarPalette(
      { color: { light: '#ffcc00', dark: '#0d0e35' } },
      noBrand,
    )
    expect(palette.light).toEqual({ background: '#ffcc00', text: '#000000' })
    expect(palette.dark).toEqual({ background: '#0d0e35', text: '#ffffff' })
  })

  it('uses the generated brand colour of each theme for "primary"', () => {
    const palette = generateAppBarPalette(
      { color: { light: 'primary' } },
      brand,
    )
    expect(palette.light).toEqual({ background: '#0b6e4f', text: '#ffffff' })
    // The dark theme brand colour is lightened for the dark page
    expect(palette.dark).toEqual({ background: '#0f9a6f', text: '#000000' })
    expect(palette.warnings).toEqual([])
  })

  it('warns once and keeps the style sheet for "primary" without a brand colour', () => {
    const palette = generateAppBarPalette(
      { color: { light: 'primary', dark: '#0d0e35' } },
      noBrand,
    )
    expect(palette.light).toBeUndefined()
    expect(palette.dark).toEqual({ background: '#0d0e35', text: '#ffffff' })
    expect(palette.warnings).toEqual([
      'appBar "primary" needs colors.primary; the light theme keeps the app bar colour of the style sheet.',
    ])
    expect(
      generateAppBarPalette({ color: { light: 'primary' } }, noBrand).warnings,
    ).toHaveLength(1)
  })

  it.each([
    '#000000',
    '#ffffff',
    '#777777',
    '#767676',
    '#ff0000',
    '#00ff00',
    '#0000ff',
    '#ffcc00',
    '#0b6e4f',
    '#808080',
  ])('has text with WCAG AA contrast on %s', (color) => {
    const { light } = generateAppBarPalette(
      { color: { light: color } },
      noBrand,
    )
    expect(
      contrastRatio(light!.text, light!.background),
    ).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })
})

describe('appBarCss', () => {
  it('sets the app bar variables per theme, with !important', () => {
    const palette = generateAppBarPalette(
      {
        color: { light: '#ffcc00', dark: '#0d0e35' },
        image: { light: 'bar.jpg', dark: '/bar-dark.jpg' },
      },
      noBrand,
    )
    expect(hasAppBarPalette(palette)).toBe(true)
    expect(appBarCss(palette, (path) => `https://cdn.test/${path}`)).toBe(
      [
        ':root:not(.dark) {',
        '  --weboc-app-bar-bg-color: #ffcc00 !important;',
        '  --weboc-app-bar-color: #000000 !important;',
        '  --weboc-app-bar-bg-image: url("https://cdn.test/bar.jpg") !important;',
        '}',
        ':root.dark {',
        '  --weboc-app-bar-bg-color: #0d0e35 !important;',
        '  --weboc-app-bar-color: #ffffff !important;',
        '  --weboc-app-bar-bg-image: url("https://cdn.test//bar-dark.jpg") !important;',
        '}',
        '',
      ].join('\n'),
    )
  })

  it('sets only the image without a colour', () => {
    const palette = generateAppBarPalette(
      { image: { light: 'a "b".jpg', dark: 'a "b".jpg' } },
      noBrand,
    )
    expect(appBarCss(palette)).toBe(
      [
        ':root:not(.dark) {',
        '  --weboc-app-bar-bg-image: url("a \\"b\\".jpg") !important;',
        '}',
        ':root.dark {',
        '  --weboc-app-bar-bg-image: url("a \\"b\\".jpg") !important;',
        '}',
        '',
      ].join('\n'),
    )
  })

  it('leaves a theme without a usable colour to the style sheet', () => {
    // "primary" without colors.primary in dark: only a light rule, and that
    // rule must not match the dark theme
    const palette = generateAppBarPalette(
      { color: { light: '#ffffff', dark: 'primary' } },
      noBrand,
    )
    expect(palette.dark).toBeUndefined()
    const css = appBarCss(palette)
    expect(css).toContain(':root:not(.dark) {')
    expect(css).not.toContain(':root.dark')
  })

  it('is empty without colours or image', () => {
    expect(appBarCss({ warnings: [] })).toBe('')
  })
})

describe('isDarkBackground', () => {
  it.each([
    ['rgb(8, 12, 128)', true],
    ['rgb(13, 14, 53)', true],
    ['rgb(249, 225, 30)', false],
    ['rgba(11, 110, 79, 1)', true],
    ['rgb(255 255 255 / 80%)', false],
    ['rgb(8 12 128)', true],
    ['rgba(8, 12, 128, 60%)', true],
    ['#0b6e4f', true],
    ['#ffcc00', false],
  ])('%s is dark: %s', (color, dark) => {
    expect(isDarkBackground(color)).toBe(dark)
  })

  it.each([
    undefined,
    '',
    'rgba(0, 0, 0, 0)',
    'rgba(0, 0, 0, 40%)',
    'rgb(0, 0)',
    'rgb(0, 0, 0, 1, 1)',
    'rgb(10%, 0, 0)',
    'transparent',
    'none',
  ])('is unknown for %j', (color) => {
    expect(isDarkBackground(color)).toBeUndefined()
  })
})

describe('dimmedOnAppBar', () => {
  it('is fainter than the text and stays readable', () => {
    for (const [background, text] of [
      ['rgb(23, 41, 74)', 'rgb(255, 255, 255)'],
      ['#ffcc00', '#000000'],
      ['#ffffff', '#000000'],
    ]) {
      const dimmed = dimmedOnAppBar(background, text)!
      expect(dimmed).toBeDefined()
      const bar = background.startsWith('rgb') ? '#17294a' : background
      expect(contrastRatio(dimmed, bar)).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })

  it('is undefined without room for a fainter colour, or a known one', () => {
    expect(dimmedOnAppBar('#767676', '#ffffff')).toBeUndefined()
    expect(dimmedOnAppBar('rgba(0, 0, 0, 0)', '#ffffff')).toBeUndefined()
    expect(dimmedOnAppBar(undefined, '#ffffff')).toBeUndefined()
  })
})

describe('isIconVisibleOnAppBar', () => {
  it('needs a contrast of 3:1', () => {
    expect(isIconVisibleOnAppBar('#17294a', '#fb8c00')).toBe(true)
    expect(isIconVisibleOnAppBar('#ffcc00', '#fb8c00')).toBe(false)
    expect(isIconVisibleOnAppBar('transparent', '#fb8c00')).toBe(false)
  })
})
