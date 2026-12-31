/*
 * Theme presets (#2470): named sets of values for the design tokens of
 * src/styles/ui.css. A preset changes no component or markup, only tokens,
 * so one build serves every preset. `material` is the defaults of ui.css.
 *
 * Token names are without the `--ui-` prefix. Colours that Vuetify needs as
 * well (see VUETIFY_COLORS in css.ts) must be hex, so they can be bridged.
 */

export const PRESET_NAMES = [
  'material',
  'tempo',
  'material3',
  'fluent',
  'flat',
  'high-contrast',
  'rijkshuisstijl',
] as const

export type PresetName = (typeof PRESET_NAMES)[number]

const presetNames: ReadonlySet<unknown> = new Set<PresetName>(PRESET_NAMES)

export function isPresetName(value: unknown): value is PresetName {
  return presetNames.has(value)
}

/** Token values, by name without the `--ui-` prefix */
export type PresetTokens = Readonly<Record<string, string>>

export interface PresetDefinition {
  /** The density for a mouse when the density setting is `auto` */
  density: 'compact' | 'comfortable'
  /** A CSS font-family value for the WebOC and Vuetify */
  font?: string
  /** Tokens for both themes: radii, border width, focus ring */
  tokens: PresetTokens
  light: PresetTokens
  dark: PresetTokens
  /** Vuetify variables for both themes, by name without `--v-` */
  vuetify?: PresetTokens
}

const SYSTEM_FONT =
  'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"'

/** The raised (cards), overlay (menus) and dialog shadow */
function shadows(
  raised: string,
  overlay: string,
  dialog: string,
): Record<'shadow-raised' | 'shadow' | 'shadow-dialog', string> {
  return { 'shadow-raised': raised, shadow: overlay, 'shadow-dialog': dialog }
}

const NO_SHADOWS = shadows('none', 'none', 'none')

/** The floating shadows are the same in light and dark, as in Tempo */
const TEMPO_ELEVATION = {
  ...shadows(
    '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
    '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  ),
  // Cards in the page are flat, with only a border
  'card-bg': 'var(--ui-surface-raised)',
  'shadow-card': '0 0 0 var(--ui-border-width) var(--ui-border)',
}

/** Tempo's Segmented: one border, the checked item a flat grey fill */
const TEMPO_SEGMENTED = {
  'segmented-bg': 'transparent',
  'segmented-shadow':
    'inset 0 0 0 var(--ui-border-width) var(--ui-control-border)',
  'segmented-checked-bg': 'var(--ui-active)',
  'segmented-checked-shadow': 'none',
}

/** Toggle groups look like the Segmented: grey fill, unbroken border */
const TEMPO_TOGGLE = {
  'toggle-text': 'var(--ui-muted)',
  'toggle-pressed-bg': 'var(--ui-active)',
  'toggle-pressed-text': 'var(--ui-active-text)',
  'toggle-pressed-border': 'var(--ui-control-border)',
}

/**
 * Tempo (RemarkableEarth): unstyled ui-sdk.dev components with Tailwind CSS 4
 * classes. Values are those of its `--tempo-*` tokens and components/ui, with
 * the oklch palette of Tailwind 4 in hex. Neutral greys, a near-black "filled"
 * button that is inverted in dark, sky blue only for focus and "on" states,
 * 6px controls, 8px containers, 4px items and badges, flat bordered cards.
 *
 * Containers have a lighter border than controls. Page, panel and raised
 * surfaces of Tempo are `surface`, `surface-light` and `surface-raised`.
 *
 * Different from Tempo for contrast: `error` is red-600 in light and `success`
 * emerald-700, as they are text colours here (Tempo's red-500 and emerald-500
 * are below 4.5:1 on white).
 */
const tempo: PresetDefinition = {
  density: 'compact',
  font: SYSTEM_FONT,
  tokens: {
    'preset-radius-control': '0.375rem',
    'preset-radius-container': '0.5rem',
    'preset-radius-item': '0.25rem',
    'preset-radius-chip': '0.25rem',
    'preset-radius-icon-button': '0.375rem',
    'table-header-weight': '400',
    'segmented-inset': 'var(--ui-border-width)',
  },
  light: {
    brand: '#0069a8',
    'brand-contrast': '#ffffff',
    background: '#ffffff',
    surface: '#ffffff',
    'surface-raised': '#ffffff',
    'surface-light': '#fafafa',
    frame: '#f5f5f5',
    contrast: '#171717',
    'on-surface': '#171717',
    muted: '#737373',
    disabled: '#a1a1a1',
    border: '#e5e5e5',
    'control-border': '#d4d4d4',
    hover: '#f5f5f5',
    active: '#e5e5e5',
    'active-text': 'var(--ui-on-surface)',
    ring: '#0084d1',
    scrim: 'rgb(0 0 0 / 0.4)',
    'surface-variant': '#171717',
    'on-surface-variant': '#ffffff',
    'switch-bg': 'var(--ui-control-border)',
    'switch-thumb': '#ffffff',
    'table-header-bg': 'var(--ui-surface)',
    'table-hover-bg': 'var(--ui-hover)',
    'table-selected-bg': 'var(--ui-active)',
    'table-selected-indicator': 'var(--ui-on-surface)',
    'table-editor-focus-bg': 'var(--ui-hover)',
    secondary: '#00786f',
    'on-secondary': '#ffffff',
    error: '#e7000b',
    'on-error': '#ffffff',
    warning: '#fe9a00',
    'on-warning': '#171717',
    success: '#007a55',
    'on-success': '#ffffff',
    info: '#0069a8',
    'on-info': '#ffffff',
    'button-filled-bg': '#171717',
    'button-filled-text': '#ffffff',
    'button-filled-hover-bg': '#404040',
    'button-filled-hover-brightness': '100%',
    'button-outlined-text': '#171717',
    'button-outlined-border': 'var(--ui-control-border)',
    ...TEMPO_SEGMENTED,
    ...TEMPO_TOGGLE,
    ...TEMPO_ELEVATION,
  },
  dark: {
    brand: '#00bcff',
    'brand-contrast': '#0a0a0a',
    background: '#0a0a0a',
    surface: '#0a0a0a',
    'surface-raised': '#171717',
    'surface-light': '#171717',
    frame: '#171717',
    contrast: '#f5f5f5',
    'on-surface': '#f5f5f5',
    muted: '#a1a1a1',
    disabled: '#525252',
    border: '#262626',
    'control-border': '#404040',
    'popup-border': '#404040',
    hover: '#262626',
    active: '#404040',
    'active-text': 'var(--ui-on-surface)',
    ring: '#0084d1',
    scrim: 'rgb(0 0 0 / 0.4)',
    'surface-variant': '#f5f5f5',
    'on-surface-variant': '#171717',
    'switch-bg': 'var(--ui-control-border)',
    'switch-thumb': '#ffffff',
    'table-header-bg': 'var(--ui-surface)',
    'table-hover-bg': 'var(--ui-hover)',
    'table-selected-bg': 'var(--ui-active)',
    'table-selected-indicator': 'var(--ui-on-surface)',
    'table-editor-focus-bg': 'var(--ui-hover)',
    secondary: '#00d5be',
    'on-secondary': '#0a0a0a',
    error: '#fb2c36',
    'on-error': '#0a0a0a',
    warning: '#fe9a00',
    'on-warning': '#0a0a0a',
    success: '#00bc7d',
    'on-success': '#0a0a0a',
    info: '#00bcff',
    'on-info': '#0a0a0a',
    'button-filled-bg': '#f5f5f5',
    'button-filled-text': '#171717',
    'button-filled-hover-bg': '#e5e5e5',
    'button-filled-hover-brightness': '100%',
    'button-outlined-text': '#f5f5f5',
    'button-outlined-border': 'var(--ui-control-border)',
    ...TEMPO_SEGMENTED,
    ...TEMPO_TOGGLE,
    ...TEMPO_ELEVATION,
  },
}

/**
 * Material Design 3 (baseline scheme): tonal surfaces, pill-shaped controls,
 * 12px containers, primary-coloured text buttons and a comfortable density.
 */
const material3: PresetDefinition = {
  density: 'comfortable',
  font: `Roboto, ${SYSTEM_FONT}`,
  tokens: {
    'preset-radius-control': '9999px',
    'preset-radius-container': '0.75rem',
    'table-header-weight': '600',
  },
  light: {
    brand: '#6750a4',
    'brand-contrast': '#ffffff',
    background: '#fef7ff',
    surface: '#fef7ff',
    'surface-raised': '#f3edf7',
    contrast: '#1d1b20',
    'on-surface': '#1d1b20',
    muted: '#49454f',
    disabled: 'rgb(29 27 32 / 0.38)',
    border: '#cac4d0',
    hover: 'rgb(29 27 32 / 0.08)',
    active: '#e8def8',
    'table-header-bg': 'var(--ui-surface-raised)',
    'table-header-text': 'var(--ui-on-surface)',
    'table-hover-bg':
      'color-mix(in srgb, var(--ui-contrast) 8%, var(--ui-surface))',
    'table-selected-bg': 'var(--ui-active)',
    'table-editor-bg': 'var(--ui-surface-raised)',
    'table-editor-focus-bg': 'var(--ui-active)',
    secondary: '#625b71',
    'on-secondary': '#ffffff',
    error: '#b3261e',
    'on-error': '#ffffff',
    warning: '#7d5700',
    'on-warning': '#ffffff',
    success: '#386a20',
    'on-success': '#ffffff',
    info: '#00639b',
    'on-info': '#ffffff',
    'button-outlined-border': '#79747e',
    'button-text-text': '#6750a4',
  },
  dark: {
    brand: '#d0bcff',
    'brand-contrast': '#381e72',
    background: '#141218',
    surface: '#141218',
    'surface-raised': '#211f26',
    contrast: '#e6e0e9',
    'on-surface': '#e6e0e9',
    muted: '#cac4d0',
    disabled: 'rgb(230 224 233 / 0.38)',
    border: '#49454f',
    hover: 'rgb(230 224 233 / 0.08)',
    active: '#4a4458',
    'table-header-bg': 'var(--ui-surface-raised)',
    'table-header-text': 'var(--ui-on-surface)',
    'table-hover-bg':
      'color-mix(in srgb, var(--ui-contrast) 8%, var(--ui-surface))',
    'table-selected-bg': 'var(--ui-active)',
    'table-editor-bg': 'var(--ui-surface-raised)',
    'table-editor-focus-bg': 'var(--ui-active)',
    secondary: '#ccc2dc',
    'on-secondary': '#332d41',
    error: '#f2b8b5',
    'on-error': '#601410',
    warning: '#ffb951',
    'on-warning': '#452b00',
    success: '#a0d681',
    'on-success': '#0c3900',
    info: '#9ccaff',
    'on-info': '#003256',
    'button-outlined-border': '#938f99',
    'button-text-text': '#d0bcff',
  },
}

/**
 * Microsoft Fluent 2: neutral greys, the Fluent brand blue, small radii,
 * hairline strokes, light two-part shadows and Segoe UI.
 */
const fluent: PresetDefinition = {
  density: 'compact',
  font: `"Segoe UI Variable Text", "Segoe UI", ${SYSTEM_FONT}`,
  tokens: {
    'preset-radius-control': '0.25rem',
    'preset-radius-container': '0.5rem',
    'border-width': '0.5px',
    'button-border-width': '0.5px',
    'table-header-weight': '600',
  },
  light: {
    brand: '#0f6cbd',
    'brand-contrast': '#ffffff',
    background: '#fafafa',
    surface: '#ffffff',
    'surface-raised': '#ffffff',
    contrast: '#242424',
    'on-surface': '#242424',
    muted: '#616161',
    disabled: '#bdbdbd',
    border: '#d1d1d1',
    hover: '#f5f5f5',
    active: '#ebebeb',
    'table-header-bg': 'var(--ui-surface)',
    'table-header-text': 'var(--ui-on-surface)',
    'table-hover-bg': 'var(--ui-hover)',
    'table-selected-bg': 'var(--ui-active)',
    'table-editor-focus-bg': 'var(--ui-surface)',
    secondary: '#616161',
    'on-secondary': '#ffffff',
    error: '#c50f1f',
    'on-error': '#ffffff',
    warning: '#bc4b09',
    'on-warning': '#ffffff',
    success: '#107c10',
    'on-success': '#ffffff',
    info: '#0f6cbd',
    'on-info': '#ffffff',
    'button-outlined-text': '#242424',
    ...shadows(
      '0 0 2px rgb(0 0 0 / 0.12), 0 2px 4px rgb(0 0 0 / 0.14)',
      '0 0 2px rgb(0 0 0 / 0.12), 0 8px 16px rgb(0 0 0 / 0.14)',
      '0 0 8px rgb(0 0 0 / 0.12), 0 32px 64px rgb(0 0 0 / 0.14)',
    ),
  },
  dark: {
    brand: '#479ef5',
    'brand-contrast': '#000000',
    background: '#1f1f1f',
    surface: '#292929',
    'surface-raised': '#292929',
    contrast: '#ffffff',
    'on-surface': '#ffffff',
    muted: '#adadad',
    disabled: '#5c5c5c',
    border: '#666666',
    hover: '#3d3d3d',
    active: '#383838',
    'table-header-bg': 'var(--ui-surface)',
    'table-header-text': 'var(--ui-on-surface)',
    'table-hover-bg': 'var(--ui-hover)',
    'table-selected-bg': 'var(--ui-active)',
    'table-editor-focus-bg': 'var(--ui-surface)',
    secondary: '#adadad',
    'on-secondary': '#000000',
    // Lighter than #dc626d of Fluent, for 4.5:1 as text
    error: '#e37d80',
    'on-error': '#000000',
    warning: '#faa06b',
    'on-warning': '#000000',
    success: '#54b054',
    'on-success': '#000000',
    info: '#479ef5',
    'on-info': '#000000',
    'button-filled-bg': '#115ea3',
    'button-filled-text': '#ffffff',
    'button-outlined-text': '#ffffff',
    ...shadows(
      '0 0 2px rgb(0 0 0 / 0.24), 0 2px 4px rgb(0 0 0 / 0.28)',
      '0 0 2px rgb(0 0 0 / 0.24), 0 8px 16px rgb(0 0 0 / 0.28)',
      '0 0 8px rgb(0 0 0 / 0.24), 0 32px 64px rgb(0 0 0 / 0.28)',
    ),
  },
}

/**
 * Flat: for busy operational screens and wall displays. Square, no shadows,
 * hairline borders as the only separation, neutral greys, colour only for
 * state, and status colours that are far apart.
 */
const flat: PresetDefinition = {
  density: 'compact',
  font: SYSTEM_FONT,
  tokens: {
    'preset-radius-control': '0px',
    'preset-radius-container': '0px',
    'border-width': '0.5px',
    'button-border-width': '0.5px',
    'table-header-weight': '600',
  },
  light: {
    background: '#ffffff',
    surface: '#ffffff',
    'surface-raised': '#ffffff',
    contrast: '#18181b',
    'on-surface': '#18181b',
    muted: '#52525b',
    disabled: '#a1a1aa',
    border: '#d4d4d8',
    hover: '#f4f4f5',
    active: '#e4e4e7',
    'table-header-bg': 'var(--ui-surface)',
    'table-header-text': 'var(--ui-on-surface)',
    'table-hover-bg': 'var(--ui-hover)',
    'table-selected-bg': 'var(--ui-active)',
    'table-editor-focus-bg': 'var(--ui-hover)',
    error: '#dc2626',
    'on-error': '#ffffff',
    warning: '#f59e0b',
    'on-warning': '#18181b',
    success: '#15803d',
    'on-success': '#ffffff',
    info: '#1d4ed8',
    'on-info': '#ffffff',
    'button-outlined-text': '#18181b',
    ...NO_SHADOWS,
  },
  dark: {
    background: '#09090b',
    surface: '#18181b',
    'surface-raised': '#18181b',
    contrast: '#fafafa',
    'on-surface': '#fafafa',
    muted: '#a1a1aa',
    disabled: '#52525b',
    border: '#3f3f46',
    hover: '#27272a',
    active: '#3f3f46',
    // Brand text on the grey of `active`; the default mix is 4.2:1
    'active-text':
      'color-mix(in srgb, var(--ui-brand) 70%, var(--ui-contrast))',
    'table-header-bg': 'var(--ui-surface)',
    'table-header-text': 'var(--ui-on-surface)',
    'table-hover-bg': 'var(--ui-hover)',
    'table-selected-bg': 'var(--ui-active)',
    'table-editor-focus-bg': 'var(--ui-hover)',
    error: '#f87171',
    'on-error': '#09090b',
    warning: '#fbbf24',
    'on-warning': '#09090b',
    success: '#4ade80',
    'on-success': '#09090b',
    info: '#60a5fa',
    'on-info': '#09090b',
    'button-outlined-text': '#fafafa',
    ...NO_SHADOWS,
  },
  vuetify: {
    'shadow-key-opacity': '0',
    'shadow-ambient-opacity': '0',
  },
}

/**
 * High contrast (WCAG 2.2 AAA): text and controls at 7:1 or more, opaque
 * text and borders, bold borders, a wider focus ring in the text colour and
 * a comfortable density.
 */
const highContrast: PresetDefinition = {
  density: 'comfortable',
  font: SYSTEM_FONT,
  tokens: {
    'border-width': '2px',
    'button-border-width': '2px',
    'ring-width': '3px',
    'table-header-weight': '700',
    'table-focus-outline-style': 'solid',
  },
  light: {
    brand: '#0645ad',
    'brand-contrast': '#ffffff',
    background: '#ffffff',
    surface: '#ffffff',
    'surface-raised': '#ffffff',
    contrast: '#000000',
    'on-surface': '#000000',
    muted: '#3d3d3d',
    disabled: '#6b6b6b',
    border: '#000000',
    hover: '#e6e6e6',
    active: '#d6e4ff',
    'table-header-bg': 'var(--ui-surface-raised)',
    'table-header-text': 'var(--ui-on-surface)',
    'table-hover-bg': 'var(--ui-hover)',
    'table-selected-bg': 'var(--ui-active)',
    'table-row-border': 'var(--ui-on-surface)',
    'table-selected-row-border': 'var(--ui-on-surface)',
    'table-selected-indicator': 'var(--ui-on-surface)',
    'table-editor-bg': 'var(--ui-surface)',
    'table-editor-focus-bg': 'var(--ui-surface)',
    ring: '#000000',
    secondary: '#00563f',
    'on-secondary': '#ffffff',
    error: '#a50e0e',
    'on-error': '#ffffff',
    warning: '#7a4100',
    'on-warning': '#ffffff',
    success: '#0a5c12',
    'on-success': '#ffffff',
    info: '#0645ad',
    'on-info': '#ffffff',
    'button-outlined-border': '#000000',
    'button-outlined-text': '#000000',
    'button-text-text': '#000000',
  },
  dark: {
    brand: '#8cb4ff',
    'brand-contrast': '#000000',
    background: '#000000',
    surface: '#000000',
    'surface-raised': '#0a0a0a',
    contrast: '#ffffff',
    'on-surface': '#ffffff',
    muted: '#e0e0e0',
    disabled: '#a6a6a6',
    border: '#ffffff',
    hover: '#262626',
    active: '#1a3a6b',
    'table-header-bg': 'var(--ui-surface-raised)',
    'table-header-text': 'var(--ui-on-surface)',
    'table-hover-bg': 'var(--ui-hover)',
    'table-selected-bg': 'var(--ui-active)',
    'table-row-border': 'var(--ui-on-surface)',
    'table-selected-row-border': 'var(--ui-on-surface)',
    'table-selected-indicator': 'var(--ui-on-surface)',
    'table-editor-bg': 'var(--ui-surface)',
    'table-editor-focus-bg': 'var(--ui-surface)',
    ring: '#ffffff',
    secondary: '#6ee7b7',
    'on-secondary': '#000000',
    error: '#ff8a8a',
    'on-error': '#000000',
    warning: '#ffc266',
    'on-warning': '#000000',
    success: '#7ee787',
    'on-success': '#000000',
    info: '#8cb4ff',
    'on-info': '#000000',
    'button-outlined-border': '#ffffff',
    'button-outlined-text': '#ffffff',
    'button-text-text': '#ffffff',
  },
  vuetify: {
    'high-emphasis-opacity': '1',
    'medium-emphasis-opacity': '0.87',
    'disabled-opacity': '0.6',
    'border-opacity': '1',
  },
}

/**
 * Rijkshuisstijl, the style of the Dutch central government: the tokens of
 * the Rijkshuisstijl Community design system
 * (@rijkshuisstijl-community/design-tokens 18, theme lintblauw) in hex.
 * Lintblauw for actions, cool greys, 4px corners, 1px borders, a black focus
 * ring and 48px targets (comfortable). The dark theme uses the dark palette
 * of the tokens with the same roles. RijksSans is not public: an
 * organisation with a licence adds its @font-face, e.g. with the branding
 * `font.url`. The older RO Sans in public/fonts/RO comes next
 * (`font.url` "fonts/RO/fonts.css"), then Fira Sans or Arial.
 */
const rijkshuisstijl: PresetDefinition = {
  density: 'comfortable',
  font: '"RijksSansVF", "RijksSans", "RO-Sans", "Fira Sans", Arial, Verdana, sans-serif',
  tokens: {
    'preset-radius-control': '4px',
    'preset-radius-container': '4px',
    'ring-width': '2px',
    'ring-offset': '2px',
  },
  light: {
    brand: '#154273',
    'brand-contrast': '#ffffff',
    background: '#ffffff',
    surface: '#ffffff',
    'surface-raised': '#ffffff',
    contrast: '#0f172a',
    'on-surface': '#0f172a',
    muted: '#334155',
    disabled: '#cbd5e1',
    border: '#64748b',
    hover: '#dce3ea',
    active: '#b8c6d5',
    ring: '#000000',
    secondary: '#01689b',
    'on-secondary': '#ffffff',
    error: '#d52b1e',
    'on-error': '#ffffff',
    warning: '#ffb612',
    'on-warning': '#0f172a',
    success: '#39870c',
    'on-success': '#ffffff',
    info: '#007bc7',
    'on-info': '#ffffff',
    'button-filled-bg': '#154273',
    'button-filled-text': '#ffffff',
    'button-outlined-border': '#154273',
    'button-outlined-text': '#154273',
    'button-text-text': '#154273',
    ...shadows(
      '0 1px 2px 0 rgb(0 0 0 / 0.06), 0 2px 4px 0 rgb(0 0 0 / 0.04)',
      '0 4px 8px 0 rgb(0 0 0 / 0.1), 0 16px 32px 0 rgb(0 0 0 / 0.08)',
      '0 4px 8px 0 rgb(0 0 0 / 0.1), 0 16px 32px 0 rgb(0 0 0 / 0.08)',
    ),
  },
  dark: {
    brand: '#6492c9',
    'brand-contrast': '#000000',
    background: '#090b0e',
    surface: '#090b0e',
    'surface-raised': '#12161c',
    contrast: '#d2def9',
    'on-surface': '#d2def9',
    muted: '#9fafc7',
    disabled: '#586474',
    border: '#8090a8',
    hover: '#272f38',
    active: '#182f48',
    ring: '#ffffff',
    secondary: '#4597cd',
    'on-secondary': '#000000',
    error: '#f34c3b',
    'on-error': '#000000',
    warning: '#c57f00',
    'on-warning': '#000000',
    success: '#57a537',
    'on-success': '#000000',
    info: '#3095e3',
    'on-info': '#000000',
    'button-filled-bg': '#6492c9',
    'button-filled-text': '#000000',
    'button-outlined-border': '#6492c9',
    'button-outlined-text': '#6492c9',
    'button-text-text': '#6492c9',
    ...shadows(
      '0 1px 2px 0 rgb(0 0 0 / 0.4), 0 2px 4px 0 rgb(0 0 0 / 0.3)',
      '0 4px 8px 0 rgb(0 0 0 / 0.5), 0 16px 32px 0 rgb(0 0 0 / 0.4)',
      '0 4px 8px 0 rgb(0 0 0 / 0.5), 0 16px 32px 0 rgb(0 0 0 / 0.4)',
    ),
  },
}

/** Every preset except `material`, which is the defaults of ui.css */
export const PRESETS: Readonly<
  Record<Exclude<PresetName, 'material'>, PresetDefinition>
> = {
  tempo,
  material3,
  fluent,
  flat,
  'high-contrast': highContrast,
  rijkshuisstijl,
}
