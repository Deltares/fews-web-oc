import { isShapeName, type ShapeName } from '@/services/useShape'
import {
  isPresetName,
  PRESET_NAMES,
  type PresetName,
} from '@/services/usePreset/presets'
import { isHexColor, type BrandColors } from './palette'

/*
 * The branding config (#2416): the `VITE_BRANDING` key of app-config.json, an
 * object or a JSON string (for a .env file). Every option is optional; without
 * the config the WebOC has the Deltares look.
 */

export type BorderName = 'hairline' | 'normal' | 'bold'
export type ElevationName = 'raised' | 'flat'
export type ButtonTextName = 'normal' | 'uppercase'

/**
 * An image for light and one for dark backgrounds; a single image is used
 * for both. Which one is shown depends on where the image is: the login page
 * follows the page theme, the app bar its own background (#2459).
 */
export interface ThemedImage {
  light: string
  dark: string
}

/** A hex colour, or `"primary"` for the generated brand colour */
export type AppBarColorValue = string

/** The app bar colour per theme; without `dark` the light one is used */
export interface AppBarColor {
  light: AppBarColorValue
  dark?: AppBarColorValue
}

/** The app bar (#2459), applied as `--weboc-app-bar-bg-color` and co. */
export interface BrandingAppBar {
  color?: AppBarColor
  /** Background image, like `--weboc-app-bar-bg-image` */
  image?: ThemedImage
}

export interface BrandingFont {
  /**
   * A CSS font-family value, e.g. `"Inter", sans-serif`. Without it the
   * font of the theme preset is used, e.g. to only load RijksSans for the
   * `rijkshuisstijl` preset with `url`.
   */
  family?: string
  /** Style sheet with the @font-face rules, e.g. from Google Fonts */
  url?: string
}

export interface BrandingConfig {
  /** Document title, login heading and logo text */
  appName?: string
  /** Shows the app name next to the logo in the app bar */
  showAppNameInAppBar?: boolean
  /** Logo for light and for dark backgrounds */
  logo?: ThemedImage
  favicon?: string
  colors?: BrandColors
  appBar?: BrandingAppBar
  font?: BrandingFont
  loginBackground?: string
  /** Default of the `ui.shape` user setting */
  shape?: ShapeName
  /** Hides the `ui.shape` user setting, so everyone has `shape` */
  shapeLocked?: boolean
  /** Default of the `ui.preset` user setting (#2470) */
  preset?: PresetName
  /** Hides the `ui.preset` user setting, so everyone has `preset` */
  presetLocked?: boolean
  border?: BorderName
  elevation?: ElevationName
  buttonText?: ButtonTextName
}

export interface BrandingParseResult {
  branding: BrandingConfig
  /** Options that were ignored, one readable message each */
  errors: string[]
}

type Parser = (value: unknown, name: string, errors: string[]) => unknown

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

const text: Parser = (value, name, errors) => {
  if (isText(value)) return value.trim()
  errors.push(`"${name}" must be a non-empty string`)
}

const boolean: Parser = (value, name, errors) => {
  if (typeof value === 'boolean') return value
  errors.push(`"${name}" must be true or false`)
}

function oneOf(
  values: readonly string[],
  is = (v: unknown) => values.includes(v as string),
): Parser {
  return (value, name, errors) => {
    if (is(value)) return value
    const options = values.map((v) => JSON.stringify(v)).join(', ')
    errors.push(
      `"${name}" must be one of ${options}, got ${JSON.stringify(value)}`,
    )
  }
}

/** Reads `{ light, dark? }` or a single value for both themes */
function themed(isValid: (v: unknown) => boolean, expected: string): Parser {
  return (value, name, errors) => {
    if (isValid(value)) return { light: value }
    if (isObject(value) && isValid(value.light)) {
      const unknown = Object.keys(value).filter(
        (k) => k !== 'light' && k !== 'dark',
      )
      for (const key of unknown)
        errors.push(`unknown property "${name}.${key}"`)
      if (value.dark === undefined) return { light: value.light }
      if (isValid(value.dark)) return { light: value.light, dark: value.dark }
      errors.push(`"${name}.dark" must be ${expected}`)
      return { light: value.light }
    }
    errors.push(`"${name}" must be ${expected} or { "light": …, "dark": … }`)
  }
}

const color = themed(isHexColor, 'a hex colour like "#0b6e4f"')

const image: Parser = (value, name, errors) => {
  const parsed = themed(isText, 'a non-empty string')(value, name, errors) as
    { light: string; dark?: string } | undefined
  if (parsed) {
    const light = parsed.light.trim()
    return { light, dark: parsed.dark?.trim() ?? light }
  }
}

/** Parses an object with the given properties; unknown ones are reported */
function object(properties: Record<string, Parser>): Parser {
  return (value, name, errors) => {
    if (!isObject(value)) {
      errors.push(`"${name}" must be an object`)
      return
    }
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      const path = name ? `${name}.${key}` : key
      const parse = properties[key]
      if (key === '$schema') continue
      if (parse === undefined) {
        errors.push(`unknown property "${path}"`)
        continue
      }
      const parsed = parse(item, path, errors)
      if (parsed !== undefined) result[key] = parsed
    }
    return result
  }
}

export function isAppBarColor(value: unknown): value is AppBarColorValue {
  return value === 'primary' || isHexColor(value)
}

const appBarColor = themed(
  isAppBarColor,
  'a hex colour like "#0b6e4f" or "primary"',
)

const appBarObject = object({ color: appBarColor, image })

/**
 * `"#0b6e4f"`, `"primary"`, `{ "light": …, "dark": … }`, or
 * `{ "color": …, "image": … }` with a colour as before and a background image
 */
const appBar: Parser = (value, name, errors) => {
  if (isObject(value) && ('color' in value || 'image' in value)) {
    const parsed = appBarObject(value, name, errors) as
      BrandingAppBar | undefined
    return parsed?.color || parsed?.image ? parsed : undefined
  }
  if (isObject(value) && !('light' in value)) {
    errors.push(
      `"${name}" must be a hex colour, "primary", { "light": …, "dark": … } or { "color": …, "image": … }`,
    )
    return
  }
  const color = appBarColor(value, name, errors)
  return color ? { color } : undefined
}

const font: Parser = (value, name, errors) => {
  if (isText(value)) return { family: value.trim() }
  const parsed = object({ family: text, url: text })(value, name, errors) as
    Partial<BrandingFont> | undefined
  if (parsed?.family || parsed?.url) return parsed
  if (parsed) errors.push(`"${name}" needs a "family" or a "url"`)
}

const shapes: ShapeName[] = ['square', 'rounded', 'pill']

const parseBranding = object({
  appName: text,
  showAppNameInAppBar: boolean,
  logo: image,
  favicon: text,
  colors: object({ primary: color, secondary: color }),
  appBar,
  font,
  loginBackground: text,
  shape: oneOf(shapes, isShapeName),
  shapeLocked: boolean,
  preset: oneOf(PRESET_NAMES, isPresetName),
  presetLocked: boolean,
  border: oneOf(['hairline', 'normal', 'bold']),
  elevation: oneOf(['raised', 'flat']),
  buttonText: oneOf(['normal', 'uppercase']),
})

/**
 * Validates the branding config. Invalid options are left out and described
 * in `errors`, so a mistake never breaks the WebOC: it keeps the default for
 * that option.
 */
export function parseBrandingConfig(raw: unknown): BrandingParseResult {
  const errors: string[] = []
  if (raw === undefined || raw === null || raw === '') {
    return { branding: {}, errors }
  }
  let value = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      return { branding: {}, errors: [`invalid JSON: ${reason}`] }
    }
  }
  if (!isObject(value)) {
    return { branding: {}, errors: ['expected an object'] }
  }
  const branding = (parseBranding(value, '', errors) ?? {}) as BrandingConfig
  return { branding, errors }
}
