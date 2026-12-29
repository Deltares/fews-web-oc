import { describe, expect, it } from 'vite-plus/test'
import {
  brandPaletteCss,
  contrastRatio,
  ensureContrast,
  generateBrandPalette,
  MIN_CONTRAST,
  onColor,
  parseHexColor,
  relativeLuminance,
  THEME_SURFACES,
  vuetifyThemeColors,
} from '@/services/useBranding/palette'

describe('colour helpers', () => {
  it('parses #rgb and #rrggbb', () => {
    expect(parseHexColor('#0b6e4f')).toEqual([11, 110, 79])
    expect(parseHexColor('#FFF')).toEqual([255, 255, 255])
    expect(parseHexColor(' #abc ')).toEqual([170, 187, 204])
  })

  it.each(['red', '#12345', '#gggggg', 'rgb(0,0,0)', ''])(
    'does not parse %j',
    (value) => {
      expect(parseHexColor(value)).toBeUndefined()
    },
  )

  it('computes the WCAG luminance and contrast', () => {
    expect(relativeLuminance('#000000')).toBe(0)
    expect(relativeLuminance('#ffffff')).toBe(1)
    expect(contrastRatio('#000000', '#ffffff')).toBe(21)
    expect(contrastRatio('#ffffff', '#000000')).toBe(21)
    // Known WCAG value: #767676 is the lightest grey with AA on white
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2)
    expect(contrastRatio('#777777', '#ffffff')).toBeLessThan(MIN_CONTRAST)
  })

  it('keeps a colour that already has enough contrast', () => {
    expect(ensureContrast('#1867C0', '#ffffff')).toBe('#1867c0')
  })

  it('darkens a colour on a light surface, keeping its hue', () => {
    const result = ensureContrast('#ffcc00', '#ffffff')
    expect(contrastRatio(result, '#ffffff')).toBeGreaterThanOrEqual(4.5)
    // Only just enough: the smallest change that passes
    expect(contrastRatio(result, '#ffffff')).toBeLessThan(4.7)
    const [r, g, b] = parseHexColor(result)!
    expect(r).toBeGreaterThan(g)
    expect(b).toBe(0)
  })

  it('lightens a colour on a dark surface', () => {
    const result = ensureContrast('#0b6e4f', '#212121')
    expect(relativeLuminance(result)).toBeGreaterThan(
      relativeLuminance('#0b6e4f'),
    )
    expect(contrastRatio(result, '#212121')).toBeGreaterThanOrEqual(4.5)
  })

  it('throws for a colour that is not a hex colour', () => {
    expect(() => ensureContrast('red', '#ffffff')).toThrow()
  })

  it('prefers white text and falls back to black', () => {
    expect(onColor('#1867c0')).toBe('#ffffff')
    expect(onColor('#ffcc00')).toBe('#000000')
    expect(onColor('#2196f3')).toBe('#000000')
  })
})

describe('generateBrandPalette', () => {
  const brands = [
    '#0b6e4f',
    '#1867c0',
    '#2196f3',
    '#e30613',
    '#ffcc00',
    '#808080',
    '#000000',
    '#ffffff',
  ]

  it.each(brands)(
    'gives %s AA contrast in both themes, for the brand and its on-colour',
    (brand) => {
      const palette = generateBrandPalette({
        primary: { light: brand },
        secondary: { light: brand },
      })
      for (const theme of ['light', 'dark'] as const) {
        const { primary, onPrimary, secondary, onSecondary } = palette[theme]
        const surface = THEME_SURFACES[theme]
        expect(contrastRatio(primary!, surface)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(onPrimary!, primary!)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(secondary!, surface)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(onSecondary!, secondary!)).toBeGreaterThanOrEqual(
          4.5,
        )
      }
    },
  )

  it('keeps a brand colour that passes and derives the dark one', () => {
    const palette = generateBrandPalette({ primary: { light: '#0B6E4F' } })
    expect(palette.light).toEqual({ primary: '#0b6e4f', onPrimary: '#ffffff' })
    expect(palette.dark).toEqual({ primary: '#0f9a6f', onPrimary: '#000000' })
    // Deriving the dark colour is expected, not a mistake
    expect(palette.warnings).toEqual([])
  })

  it('uses a dark colour that is given', () => {
    const palette = generateBrandPalette({
      primary: { light: '#0b6e4f', dark: '#7fd1b0' },
    })
    expect(palette.dark.primary).toBe('#7fd1b0')
    expect(palette.warnings).toEqual([])
  })

  it('adjusts a failing colour and explains why', () => {
    const palette = generateBrandPalette({ primary: { light: '#ffcc00' } })
    expect(palette.light.primary).toBe('#907300')
    expect(palette.dark.primary).toBe('#ffcc00')
    expect(palette.warnings).toEqual([
      'colors.primary #ffcc00 has a contrast of 1.51:1 with the light theme ' +
        'surface #ffffff; WCAG AA needs 4.5:1, so #907300 is used instead.',
    ])
  })

  it('warns about a given dark colour that fails', () => {
    const palette = generateBrandPalette({
      primary: { light: '#0b6e4f', dark: '#0b6e4f' },
    })
    expect(palette.dark.primary).toBe('#0f9a6f')
    expect(palette.warnings).toHaveLength(1)
    expect(palette.warnings[0]).toContain('dark theme surface #212121')
  })

  it('only generates the colours that are given', () => {
    expect(generateBrandPalette({})).toEqual({
      light: {},
      dark: {},
      warnings: [],
    })
    const palette = generateBrandPalette({ secondary: { light: '#e30613' } })
    expect(palette.light.primary).toBeUndefined()
    expect(palette.light.secondary).toBe('#e30613')
  })

  it('ignores invalid colours with a warning', () => {
    const palette = generateBrandPalette({
      primary: { light: 'red' },
      secondary: { light: '#e30613', dark: 'blue' },
    })
    expect(palette.light.primary).toBeUndefined()
    expect(palette.dark.secondary).toBe('#fa3f4a')
    expect(palette.warnings).toEqual([
      'colors.primary "red" is not a hex colour, ignored.',
      'colors.secondary dark "blue" is not a hex colour, derived from the light colour instead.',
    ])
  })
})

describe('brandPaletteCss', () => {
  it('darkens the hover of a brand that would fade when brighter', () => {
    const css = brandPaletteCss(
      generateBrandPalette({ primary: { light: '#2e7d32' } }),
    )
    const [light, dark] = css.split("[data-theme='dark']")
    expect(light).toContain('--ui-brand-hover-bg: color-mix(')
    expect(light).toContain('--ui-brand-hover-brightness: 100%;')
    // The dark theme has black text, which a brighter fill helps
    expect(dark).toContain('--ui-brand-hover-bg: initial;')
    expect(dark).toContain('--ui-brand-hover-brightness: initial;')
  })

  it('is empty without colours', () => {
    expect(brandPaletteCss(generateBrandPalette({}))).toBe('')
  })

  it('sets the brand tokens per theme with the selectors of ui.css', () => {
    const css = brandPaletteCss(
      generateBrandPalette({ primary: { light: '#0b6e4f' } }),
    )
    expect(css).toBe(
      '@layer theme {\n' +
        "  :root, .v-theme--light, [data-theme='light'] {\n" +
        '    --ui-brand: #0b6e4f;\n' +
        '    --ui-brand-contrast: #ffffff;\n' +
        '    --v-theme-primary: 11,110,79;\n' +
        '    --v-theme-on-primary: 255,255,255;\n' +
        '  }\n' +
        "  .v-theme--dark, [data-theme='dark'] {\n" +
        '    --ui-brand: #0f9a6f;\n' +
        '    --ui-brand-contrast: #000000;\n' +
        '    --v-theme-primary: 15,154,111;\n' +
        '    --v-theme-on-primary: 0,0,0;\n' +
        '  }\n' +
        '}\n',
    )
  })
})

describe('vuetifyThemeColors', () => {
  it('maps the palette to Vuetify theme colours', () => {
    const palette = generateBrandPalette({
      primary: { light: '#0b6e4f' },
      secondary: { light: '#e30613' },
    })
    expect(vuetifyThemeColors(palette).light).toEqual({
      primary: '#0b6e4f',
      'on-primary': '#ffffff',
      secondary: '#e30613',
      'on-secondary': '#ffffff',
    })
    expect(vuetifyThemeColors(generateBrandPalette({}))).toEqual({
      light: {},
      dark: {},
    })
  })
})
