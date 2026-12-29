/*
 * Colour palette for a brand (#2416): the brand colours and their "on"
 * colours for the light and the dark theme, checked against WCAG AA.
 * Pure functions, so they can be tested without a browser.
 */

/** WCAG AA contrast for normal text */
export const MIN_CONTRAST = 4.5

/**
 * The surfaces brand colours are checked against, per theme: the darkest
 * surface token of the light theme and the lightest of the dark theme in
 * src/styles/ui.css, so a colour that passes passes on every ui.css surface.
 * Vuetify surfaces that are still in use, like `surface-light` (#eeeeee
 * light, #424242 dark), are not checked; a colour just above 4.5:1 can be
 * slightly below it there.
 */
export const THEME_SURFACES = {
  light: '#ffffff',
  dark: '#212121',
} as const

export type ThemeName = keyof typeof THEME_SURFACES

const WHITE = '#ffffff'
const BLACK = '#000000'

/** A brand colour; without `dark` the dark theme colour is derived from it */
export interface BrandColor {
  light: string
  dark?: string
}

export interface BrandColors {
  primary?: BrandColor
  secondary?: BrandColor
}

/** The generated colours of one theme, as lowercase #rrggbb */
export interface ThemePalette {
  primary?: string
  onPrimary?: string
  secondary?: string
  onSecondary?: string
}

export interface BrandPalette {
  light: ThemePalette
  dark: ThemePalette
  /** Colours that were adjusted or ignored, for a console warning */
  warnings: string[]
}

type Rgb = [number, number, number]

/** Parses `#rgb` or `#rrggbb`; undefined for anything else */
export function parseHexColor(value: string): Rgb | undefined {
  const match = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value.trim())
  if (!match) return undefined
  const hex =
    match[1].length === 3
      ? [...match[1]].map((digit) => digit + digit).join('')
      : match[1]
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && parseHexColor(value) !== undefined
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

function luminanceOf([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

function ratio(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** WCAG relative luminance of a hex colour */
export function relativeLuminance(hex: string): number {
  const rgb = parseHexColor(hex)
  if (!rgb) throw new Error(`Not a hex colour: ${hex}`)
  return luminanceOf(rgb)
}

/** WCAG contrast ratio of two hex colours, from 1 to 21 */
export function contrastRatio(a: string, b: string): number {
  return ratio(relativeLuminance(a), relativeLuminance(b))
}

function rgbToHsl([r, g, b]: Rgb): Rgb {
  const [rs, gs, bs] = [r / 255, g / 255, b / 255]
  const max = Math.max(rs, gs, bs)
  const min = Math.min(rs, gs, bs)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === rs) h = ((gs - bs) / d) % 6
  else if (max === gs) h = (bs - rs) / d + 2
  else h = (rs - gs) / d + 4
  return [(h * 60 + 360) % 360, s, l]
}

function hslToRgb([h, s, l]: Rgb): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const sector = Math.floor(h / 60) % 6
  const [r, g, b] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][sector]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

/**
 * The lightness closest to that of `hsl`, towards `end` (0 darker, 1
 * lighter), at which the colour contrasts `minRatio` with a background of
 * luminance `background`. Luminance grows with the lightness, so a binary
 * search finds it.
 */
function lightnessFor(
  hsl: Rgb,
  background: number,
  minRatio: number,
  end: 0 | 1,
): string | undefined {
  // The luminance a darker or lighter colour needs for the contrast
  const darkest = (background + 0.05) / minRatio - 0.05
  const lightest = minRatio * (background + 0.05) - 0.05
  const passes = (l: number) => {
    const luminance = luminanceOf(hslToRgb([hsl[0], hsl[1], l]))
    return end === 0 ? luminance <= darkest : luminance >= lightest
  }
  if (!passes(end)) return undefined
  let [bad, good] = [hsl[2], end as number]
  for (let i = 0; i < 30; i++) {
    const mid = (bad + good) / 2
    if (passes(mid)) good = mid
    else bad = mid
  }
  // Rounding to whole channels can drop the contrast just below the minimum
  const step = end === 1 ? 0.002 : -0.002
  let l = good
  let hex = toHex(hslToRgb([hsl[0], hsl[1], l]))
  while (ratio(relativeLuminance(hex), background) < minRatio) {
    l = Math.min(1, Math.max(0, l + step))
    hex = toHex(hslToRgb([hsl[0], hsl[1], l]))
  }
  return hex
}

/**
 * Returns `color` when it contrasts at least `minRatio` with `background`.
 * Otherwise the colour with the same hue and saturation and the nearest
 * lightness that does (darker or lighter, whichever is the smaller change).
 */
export function ensureContrast(
  color: string,
  background: string,
  minRatio = MIN_CONTRAST,
): string {
  const rgb = parseHexColor(color)
  if (!rgb) throw new Error(`Not a hex colour: ${color}`)
  const hex = toHex(rgb)
  const bg = relativeLuminance(background)
  if (ratio(luminanceOf(rgb), bg) >= minRatio) return hex
  const hsl = rgbToHsl(rgb)
  const darker = lightnessFor(hsl, bg, minRatio, 0)
  const lighter = lightnessFor(hsl, bg, minRatio, 1)
  if (lighter === undefined) return darker ?? (bg > 0.18 ? BLACK : WHITE)
  if (darker === undefined) return lighter
  // The smaller change in lightness; darker on a tie
  const change = (c: string) =>
    Math.abs(rgbToHsl(parseHexColor(c)!)[2] - hsl[2])
  return change(lighter) < change(darker) ? lighter : darker
}

/**
 * The text colour on `color`: white, as the default theme, when it has
 * enough contrast, otherwise black. One of the two always has at least
 * 4.58:1.
 */
export function onColor(color: string, minRatio = MIN_CONTRAST): string {
  if (contrastRatio(WHITE, color) >= minRatio) return WHITE
  return contrastRatio(BLACK, color) >= contrastRatio(WHITE, color)
    ? BLACK
    : WHITE
}

function themeColor(
  name: string,
  color: BrandColor,
  theme: ThemeName,
  warnings: string[],
): string {
  const configured =
    theme === 'dark' ? (color.dark ?? color.light) : color.light
  const surface = THEME_SURFACES[theme]
  const result = ensureContrast(configured, surface)
  // A dark colour derived from the light one is expected to change
  const derived = theme === 'dark' && color.dark === undefined
  if (result !== toHex(parseHexColor(configured)!) && !derived) {
    const contrast = contrastRatio(configured, surface).toFixed(2)
    warnings.push(
      `${name} ${configured} has a contrast of ${contrast}:1 with the ` +
        `${theme} theme surface ${surface}; WCAG AA needs ${MIN_CONTRAST}:1, ` +
        `so ${result} is used instead.`,
    )
  }
  return result
}

function validColor(
  name: string,
  color: BrandColor | undefined,
  warnings: string[],
): BrandColor | undefined {
  if (color === undefined) return undefined
  if (!isHexColor(color.light)) {
    warnings.push(
      `${name} ${JSON.stringify(color.light)} is not a hex colour, ignored.`,
    )
    return undefined
  }
  if (color.dark !== undefined && !isHexColor(color.dark)) {
    warnings.push(
      `${name} dark ${JSON.stringify(color.dark)} is not a hex colour, derived from the light colour instead.`,
    )
    return { light: color.light }
  }
  return color
}

/**
 * Generates the brand colours for both themes from one or two brand colours.
 * Each colour is adjusted, keeping its hue, until it has WCAG AA contrast
 * (4.5:1) with the surfaces of the theme, because the brand colour is also
 * used for text (outlined and text buttons) and focus rings. The on-colour is
 * white or black, whichever is readable on it. Colours that are not given
 * are left out, so the theme keeps its default.
 */
export function generateBrandPalette(colors: BrandColors): BrandPalette {
  const warnings: string[] = []
  const palette: BrandPalette = { light: {}, dark: {}, warnings }
  const entries = [
    ['primary', 'onPrimary', 'colors.primary'],
    ['secondary', 'onSecondary', 'colors.secondary'],
  ] as const
  for (const [key, onKey, name] of entries) {
    const color = validColor(name, colors[key], warnings)
    if (!color) continue
    for (const theme of ['light', 'dark'] as const) {
      const value = themeColor(name, color, theme, warnings)
      palette[theme][key] = value
      palette[theme][onKey] = onColor(value)
    }
  }
  return palette
}

const CSS_TOKENS: [keyof ThemePalette, string][] = [
  ['primary', '--ui-brand'],
  ['onPrimary', '--ui-brand-contrast'],
  ['secondary', '--ui-secondary'],
  ['onSecondary', '--ui-on-secondary'],
]

const THEME_SELECTORS: Record<ThemeName, string> = {
  light: ":root, .v-theme--light, [data-theme='light']",
  dark: ".v-theme--dark, [data-theme='dark']",
}

/**
 * A hex colour as the `r,g,b` triplet of Vuetify's `--v-theme-*` variables,
 * which it uses as `rgb(var(--v-theme-primary))`.
 */
export function vuetifyRgb(hex: string): string | undefined {
  return parseHexColor(hex)?.join(',')
}

/**
 * Whether the hover of a filled button, which gets brighter, would take white
 * text on `theme` below 4.5:1. `filter: brightness()` can't brighten white
 * text along with its fill.
 */
function fadesOnHover({ primary, onPrimary }: ThemePalette): boolean {
  if (!primary || onPrimary !== WHITE) return false
  const brighter = parseHexColor(primary)!.map((c) => Math.min(255, c * 1.1))
  return contrastRatio(WHITE, toHex(brighter as Rgb)) < MIN_CONTRAST
}

/**
 * Then the fill is darkened under the text instead. Both themes are set, so
 * one does not leave its hover to the other through `:root`; `initial` is the
 * hover of ui.css.
 */
function hoverDeclarations(darken: boolean): string[] {
  const background = darken
    ? 'color-mix(in srgb, #000000 12%, var(--ui-button-filled-bg))'
    : 'initial'
  return [
    `    --ui-brand-hover-bg: ${background};`,
    `    --ui-brand-hover-brightness: ${darken ? '100%' : 'initial'};`,
  ]
}

/**
 * The palette as CSS for the `--ui-*` tokens, with the selectors of
 * src/styles/ui.css, in the same `theme` layer. Added after ui.css, it
 * overrides its defaults and a theme preset (src/services/usePreset); custom
 * style sheets (not in a layer) still win. The Vuetify colours are in it as
 * well, so they win over the Vuetify colours of a preset.
 * Empty when the palette has no colours.
 */
export function brandPaletteCss(palette: BrandPalette): string {
  const darkensHover = fadesOnHover(palette.light) || fadesOnHover(palette.dark)
  const blocks = (['light', 'dark'] as const)
    .map((theme) => {
      const declarations = CSS_TOKENS.filter(
        ([key]) => palette[theme][key] !== undefined,
      ).map(([key, token]) => `    ${token}: ${palette[theme][key]};`)
      const vuetify = VUETIFY_COLORS.flatMap(([key, name]) => {
        const rgb = vuetifyRgb(palette[theme][key] ?? '')
        return rgb ? [`    --v-theme-${name}: ${rgb};`] : []
      })
      if (declarations.length === 0) return ''
      const hover = darkensHover
        ? hoverDeclarations(fadesOnHover(palette[theme]))
        : []
      return `  ${THEME_SELECTORS[theme]} {\n${[...declarations, ...hover, ...vuetify].join('\n')}\n  }\n`
    })
    .join('')
  return blocks ? `@layer theme {\n${blocks}}\n` : ''
}

const VUETIFY_COLORS: [keyof ThemePalette, string][] = [
  ['primary', 'primary'],
  ['onPrimary', 'on-primary'],
  ['secondary', 'secondary'],
  ['onSecondary', 'on-secondary'],
]

/** The palette as colours of the Vuetify light and dark themes */
export function vuetifyThemeColors(
  palette: BrandPalette,
): Record<ThemeName, Record<string, string>> {
  const colors = (theme: ThemeName) =>
    Object.fromEntries(
      VUETIFY_COLORS.filter(([key]) => palette[theme][key] !== undefined).map(
        ([key, name]) => [name, palette[theme][key]!],
      ),
    )
  return { light: colors('light'), dark: colors('dark') }
}
