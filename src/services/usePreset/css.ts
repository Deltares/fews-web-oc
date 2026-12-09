import { vuetifyRgb } from '@/services/useBranding/palette'
import {
  PRESETS,
  type PresetDefinition,
  type PresetName,
  type PresetTokens,
} from './presets'

/**
 * Vuetify colours that follow a preset, from its `--ui-*` tokens, while
 * Vuetify is still in use. The brand colours (primary, secondary) of
 * src/services/useBranding win over them.
 */
const VUETIFY_COLORS: [token: string, vuetify: string[]][] = [
  ['background', ['background']],
  ['surface', ['surface']],
  ['contrast', ['on-background', 'on-surface']],
  ['brand', ['primary']],
  ['brand-contrast', ['on-primary']],
  ['secondary', ['secondary']],
  ['on-secondary', ['on-secondary']],
  ['error', ['error']],
  ['on-error', ['on-error']],
  ['warning', ['warning']],
  ['on-warning', ['on-warning']],
  ['success', ['success']],
  ['on-success', ['on-success']],
  ['info', ['info']],
  ['on-info', ['on-info']],
  ['border', ['border-color']],
]

const LIGHT = "[data-theme='light'], .v-theme--light"
const DARK = "[data-theme='dark'], .v-theme--dark"

function declarations(tokens: PresetTokens, prefix: string): string[] {
  return Object.entries(tokens).map(
    ([name, value]) => `${prefix}${name}: ${value};`,
  )
}

/** The Vuetify colours of one theme; only hex tokens can be bridged */
function vuetifyColors(tokens: PresetTokens): string[] {
  return VUETIFY_COLORS.flatMap(([token, names]) => {
    const rgb = tokens[token] && vuetifyRgb(tokens[token])
    if (!rgb) return []
    // Vuetify's own colours are #rrggbb, so they have no opacity
    const opacity = token === 'border' ? ['--v-border-opacity: 1;'] : []
    return [...names.map((name) => `--v-theme-${name}: ${rgb};`), ...opacity]
  })
}

function block(selector: string, lines: string[]): string {
  if (lines.length === 0) return ''
  const body = lines.map((line) => '      ' + line).join('\n')
  return `    ${selector} {\n${body}\n    }\n`
}

/**
 * The CSS of one preset: its tokens on every element with
 * `data-preset="<name>"` and, per theme, on that element and every themed
 * element in it. `@scope` makes the nearest `data-preset` win, so a preset
 * on a subtree (stories, tests) works inside another one.
 */
export function presetCss(name: string, preset: PresetDefinition): string {
  const common = [
    ...declarations(preset.tokens, '--ui-'),
    ...(preset.font
      ? [`--font-family: ${preset.font};`, `--v-font-body: ${preset.font};`]
      : []),
    ...declarations(preset.vuetify ?? {}, '--v-'),
  ]
  const theme = (tokens: PresetTokens) => [
    ...declarations(tokens, '--ui-'),
    ...vuetifyColors(tokens),
  ]
  return (
    `  @scope ([data-preset='${name}']) {\n` +
    block(':scope', common) +
    block(`:scope, :is(${LIGHT})`, theme(preset.light)) +
    block(`:scope:is(${DARK}), :is(${DARK})`, theme(preset.dark)) +
    '  }\n'
  )
}

/**
 * The CSS of every preset, in the `theme.preset` layer of src/styles/ui.css:
 * after the defaults, before the style options and the brand colours.
 */
export function presetsCss(
  presets: Partial<Record<PresetName, PresetDefinition>> = PRESETS,
): string {
  const blocks = Object.entries(presets)
    .map(([name, preset]) => presetCss(name, preset))
    .join('')
  return `@layer theme.preset {\n${blocks}}\n`
}
