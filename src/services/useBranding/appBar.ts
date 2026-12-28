import type { BrandingAppBar, ThemedImage } from './config'
import {
  contrastRatio,
  isHexColor,
  onColor,
  parseHexColor,
  type BrandPalette,
  type ThemeName,
} from './palette'

/*
 * The app bar colours of the branding (#2459): the background per theme and
 * the text and icon colour on it, applied through the CSS variables of the
 * custom style sheets (`--weboc-app-bar-bg-color`, `--weboc-app-bar-bg-image`)
 * plus `--weboc-app-bar-color` for the text. Pure functions, so they can be
 * tested without a browser.
 */

/** The app bar of one theme, as lowercase #rrggbb */
export interface AppBarTheme {
  background: string
  /** Text and icons on the bar: white or black */
  text: string
}

export interface AppBarPalette {
  light?: AppBarTheme
  dark?: AppBarTheme
  image?: ThemedImage
  /** Colours that were ignored, for a console warning */
  warnings: string[]
}

const WHITE = '#ffffff'

function toHex(color: string): string {
  return `#${parseHexColor(color)!
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`
}

function appBarTheme(
  appBar: BrandingAppBar,
  palette: BrandPalette,
  theme: ThemeName,
  warnings: string[],
): AppBarTheme | undefined {
  const color = appBar.color
  if (!color) return undefined
  const configured =
    theme === 'dark' ? (color.dark ?? color.light) : color.light
  let background: string
  if (configured === 'primary') {
    const primary = palette[theme].primary
    if (!primary) {
      // Reported once, for the theme that names it
      if (theme === 'light' || color.dark === 'primary') {
        warnings.push(
          `appBar "primary" needs colors.primary; the ${theme} theme keeps the app bar colour of the style sheet.`,
        )
      }
      return undefined
    }
    background = primary
  } else if (isHexColor(configured)) {
    background = toHex(configured)
  } else {
    warnings.push(
      `appBar ${JSON.stringify(configured)} is not a hex colour or "primary", ignored.`,
    )
    return undefined
  }
  // White when it has 4.5:1, else black; one of them always has 4.58:1
  return { background, text: onColor(background) }
}

/**
 * The app bar colours for both themes. `"primary"` is the generated brand
 * colour of the theme (so it has been checked against the page as well). The
 * bar colour itself is used as configured: it is not text, and white or black
 * text always has WCAG AA contrast (4.5:1) on it. Without `dark` the light
 * colour is used in the dark theme too.
 */
export function generateAppBarPalette(
  appBar: BrandingAppBar | undefined,
  palette: BrandPalette,
): AppBarPalette {
  const warnings: string[] = []
  if (!appBar) return { warnings }
  return {
    light: appBarTheme(appBar, palette, 'light', warnings),
    dark: appBarTheme(appBar, palette, 'dark', warnings),
    image: appBar.image,
    warnings,
  }
}

/** Whether the palette sets anything, so it needs a style element */
export function hasAppBarPalette(palette: AppBarPalette): boolean {
  return !!(palette.light || palette.dark || palette.image)
}

/** The CSS variable with the text colour on the app bar */
export const APP_BAR_TEXT_VARIABLE = '--weboc-app-bar-color'

function cssUrl(url: string): string {
  return `url(${JSON.stringify(url)})`
}

/**
 * The palette as the app bar CSS variables on `<html>`, for the light
 * (`:root:not(.dark)`) and the dark theme (`:root.dark`, the class of useTheme
 * that custom style sheets use). The light rule leaves the dark theme alone,
 * so a theme without a usable colour keeps the colour of the style sheet. Not in a layer and `!important`, so the branding
 * wins over the same variables in a custom style sheet. Empty when the
 * palette sets nothing.
 */
export function appBarCss(
  palette: AppBarPalette,
  resolve: (path: string) => string = (path) => path,
): string {
  const selectors: Record<ThemeName, string> = {
    light: ':root:not(.dark)',
    dark: ':root.dark',
  }
  return (['light', 'dark'] as const)
    .map((theme) => {
      const colors = palette[theme]
      const image = palette.image?.[theme]
      const declarations = [
        colors && ['--weboc-app-bar-bg-color', colors.background],
        colors && [APP_BAR_TEXT_VARIABLE, colors.text],
        image && ['--weboc-app-bar-bg-image', cssUrl(resolve(image))],
      ]
        .filter((d): d is [string, string] => !!d)
        .map(([name, value]) => `  ${name}: ${value} !important;`)
      if (declarations.length === 0) return ''
      return `${selectors[theme]} {\n${declarations.join('\n')}\n}\n`
    })
    .join('')
}

/**
 * The channels and alpha (0–1) of `rgb(…)` or `rgba(…)`, with commas or
 * spaces and an optional `/ alpha` or percentage alpha
 */
function parseRgba(
  color: string,
): { channels: number[]; alpha: number } | undefined {
  const inner = /^rgba?\(([^()]*)\)$/i.exec(color)?.[1]
  if (inner === undefined) return undefined
  const parts = inner.trim().split(/\s*[\s,/]\s*/)
  if (parts.length !== 3 && parts.length !== 4) return undefined
  if (!parts.every((part) => /^[\d.]+%?$/.test(part))) return undefined
  const channels = parts.slice(0, 3)
  if (channels.some((part) => part.endsWith('%'))) return undefined
  const alphaPart = parts[3] ?? '1'
  const alphaScale = alphaPart.endsWith('%') ? 100 : 1
  return {
    channels: channels.map(Number),
    alpha: Number.parseFloat(alphaPart) / alphaScale,
  }
}

/** An opaque CSS colour as #rrggbb; undefined for a transparent one */
function toOpaqueHex(color: string | undefined): string | undefined {
  const trimmed = color?.trim()
  if (!trimmed) return undefined
  if (isHexColor(trimmed)) return toHex(trimmed)
  const rgba = parseRgba(trimmed)
  if (!rgba || rgba.alpha < 0.5) return undefined
  return `#${rgba.channels
    .map((c) => Math.min(255, Math.round(c)).toString(16).padStart(2, '0'))
    .join('')}`
}

// A little more than AA, as a button is tinted while the pointer is on it
const DIMMED_CONTRAST = 5

/**
 * The text colour for a part of the app bar that has no effect: fainter than
 * the other text, but only as far as it stays readable (WCAG AA). Undefined
 * when no fainter colour is, or the colours are not known.
 */
export function dimmedOnAppBar(
  background: string | undefined,
  text: string | undefined,
): string | undefined {
  const from = parseHexColor(toOpaqueHex(background) ?? '')
  const to = parseHexColor(toOpaqueHex(text) ?? '')
  if (!from || !to) return undefined
  const hex = (channels: number[]) =>
    `#${channels.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
  for (const share of [0.65, 0.75, 0.85]) {
    const mixed = hex(from.map((c, i) => c + (to[i] - c) * share))
    if (contrastRatio(mixed, hex(from)) >= DIMMED_CONTRAST) return mixed
  }
  return undefined
}

/** Whether an icon in this colour stands out from the bar (WCAG AA, 3:1) */
export function isIconVisibleOnAppBar(
  background: string | undefined,
  color: string,
): boolean {
  const bar = toOpaqueHex(background)
  const icon = toOpaqueHex(color)
  return !!bar && !!icon && contrastRatio(icon, bar) >= 3
}

/**
 * Whether a CSS colour, as `getComputedStyle` gives it (`rgb(…)` or
 * `rgba(…)`), is a dark background: one that gets white text. Undefined for
 * a transparent or unknown colour.
 */
export function isDarkBackground(
  color: string | undefined,
): boolean | undefined {
  const hex = toOpaqueHex(color)
  return hex ? onColor(hex) === WHITE : undefined
}
