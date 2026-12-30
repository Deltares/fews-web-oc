import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vite-plus/test'
import { destructiveButtonStyle } from '@/components/general/destructiveButtonStyle'
import {
  chipColorStyle,
  chipFilledHoverClasses,
  chipInteractiveClasses,
} from '@/components/ui/chip/chip'
import { VUETIFY_THEMES } from '@/plugins/vuetifyColors'
import {
  brandPaletteCss,
  contrastRatio,
  generateBrandPalette,
  MIN_CONTRAST,
  parseHexColor,
} from '@/services/useBranding/palette'
import { PRESET_NAMES, PRESETS } from '@/services/usePreset/presets'

/*
 * WCAG AA contrast (4.5:1) of the text on every filled control, for every
 * theme preset in light and dark, computed from the tokens themselves:
 * src/styles/ui.css and src/services/usePreset/presets.ts.
 */

type Theme = 'light' | 'dark'
type Tokens = Record<string, string>
type Rgba = [number, number, number, number]

const THEMES: Theme[] = ['light', 'dark']

/** The declarations of `theme.base` in ui.css that apply to one theme */
function baseTokens(theme: Theme): Tokens {
  const css = readFileSync('src/styles/ui.css', 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  )
  const start = css.indexOf('{', css.indexOf('@layer theme.base {'))
  const tokens: Tokens = {}
  let depth = 0
  let selector = ''
  let body = ''
  for (const char of css.slice(start + 1)) {
    if (char === '{') {
      depth++
      if (depth === 1) continue
    } else if (char === '}') {
      depth--
      if (depth < 0) break
      if (depth === 0) {
        const applies =
          !selector.includes('@') &&
          (selector.includes(`[data-theme='${theme}']`) ||
            /\[data-theme\](?!=)/.test(selector))
        if (applies) Object.assign(tokens, declarations(body))
        selector = ''
        body = ''
        continue
      }
    }
    if (depth === 0) selector += char
    else body += char
  }
  return tokens
}

function declarations(body: string): Tokens {
  const result: Tokens = {}
  for (const declaration of body.split(';')) {
    const match = /^\s*--ui-([\w-]+)\s*:([\s\S]+)$/.exec(declaration)
    if (match) result[match[1]] = match[2].replace(/\s+/g, ' ').trim()
  }
  return result
}

function tokensOf(preset: (typeof PRESET_NAMES)[number], theme: Theme): Tokens {
  const definition = preset === 'material' ? undefined : PRESETS[preset]
  return {
    ...baseTokens(theme),
    ...definition?.tokens,
    ...definition?.[theme],
  }
}

/** Splits at the commas that are not inside parentheses */
function splitArguments(value: string): string[] {
  const parts = ['']
  let depth = 0
  for (const char of value) {
    if (char === '(') depth++
    if (char === ')') depth--
    if (char === ',' && depth === 0) parts.push('')
    else parts[parts.length - 1] += char
  }
  return parts.map((part) => part.trim())
}

/** `color-mix(in srgb, …)`, with premultiplied alpha as in CSS */
function mix(a: Rgba, b: Rgba, share: number): Rgba {
  const alpha = a[3] * share + b[3] * (1 - share)
  const channel = (i: number) =>
    alpha === 0 ? 0 : (a[i] * a[3] * share + b[i] * b[3] * (1 - share)) / alpha
  return [channel(0), channel(1), channel(2), alpha]
}

/** `initial` leaves a custom property unset, so `var()` falls back */
function valueOf(name: string, tokens: Tokens): string | undefined {
  return tokens[name] === 'initial' ? undefined : tokens[name]
}

/** Fills in `var(--ui-…, 10%)`, which is not a colour */
function percentages(value: string, tokens: Tokens): string {
  return value.replace(
    /var\(\s*--ui-([\w-]+),\s*([\d.]+%)\s*\)/g,
    (_, name, fallback) => valueOf(name, tokens) ?? fallback,
  )
}

function colorOf(value: string, tokens: Tokens): Rgba {
  const text = percentages(value, tokens).trim()
  if (text === 'transparent') return [0, 0, 0, 0]
  if (text.startsWith('#')) return [...parseHexColor(text)!, 1]
  const inner = text.slice(text.indexOf('(') + 1, text.lastIndexOf(')'))
  if (text.startsWith('var(')) {
    const [name, fallback] = splitArguments(inner)
    const next = valueOf(name.replace('--ui-', ''), tokens) ?? fallback
    if (next === undefined) throw new Error(`Unknown token ${name}`)
    return colorOf(next, tokens)
  }
  if (text.startsWith('rgb(')) {
    const [r, g, b, alpha = 1] = inner.split(/[\s/]+/).map(Number)
    return [r, g, b, alpha]
  }
  if (text.startsWith('color-mix(')) {
    const [, first, second] = splitArguments(inner)
    const part = (argument: string) => {
      const match = /^([\s\S]*?)(?:\s+([\d.]+)%)?$/.exec(argument)!
      return { color: match[1], percent: match[2] }
    }
    const a = part(first)
    const b = part(second)
    const share = a.percent
      ? Number(a.percent) / 100
      : 1 - Number(b.percent ?? 50) / 100
    return mix(colorOf(a.color, tokens), colorOf(b.color, tokens), share)
  }
  throw new Error(`Unknown colour ${text}`)
}

/** `color` painted over an opaque one */
function over(color: Rgba, background: Rgba): Rgba {
  const channel = (i: number) =>
    color[i] * color[3] + background[i] * (1 - color[3])
  return [channel(0), channel(1), channel(2), 1]
}

/** CSS `filter: brightness()`, which changes the text as well */
function brightness([r, g, b, a]: Rgba, factor: number): Rgba {
  const channel = (c: number) => Math.min(255, c * factor)
  return [channel(r), channel(g), channel(b), a]
}

function ratioOf(text: Rgba, fill: Rgba, factor = 1): number {
  const hex = (color: Rgba) =>
    `#${brightness(color, factor)
      .slice(0, 3)
      .map((c) => Math.round(c).toString(16).padStart(2, '0'))
      .join('')}`
  return contrastRatio(hex(over(text, fill)), hex(fill))
}

/** The black under the text of a hovered filled alert, toast or chip */
const SHADE: Rgba = [0, 0, 0, 0.06]

const FILLS = [
  'primary',
  'secondary',
  'error',
  'warning',
  'success',
  'info',
] as const

/** Every text on fill combination of one theme, by name */
function pairs(tokens: Tokens): [string, number][] {
  const color = (name: string) => colorOf(`var(--ui-${name})`, tokens)
  const surface = color('surface')
  const onSurface = (name: string) => over(color(name), surface)
  const result: [string, number][] = []
  const add = (name: string, text: Rgba, fill: Rgba, factor = 1) =>
    result.push([name, ratioOf(text, fill, factor)])

  // Badges, chips, alerts, toasts, selected dates and tables
  for (const name of FILLS) {
    const text = color(`on-${name}`)
    const fill = color(name)
    add(name, text, fill)
    add(`${name}, hovered chip`, text, over(SHADE, fill))
  }
  // A button in a filled alert or toast
  for (const name of ['error', 'warning', 'success', 'info']) {
    add(
      `${name}, hovered button`,
      color(`on-${name}`),
      over(SHADE, color(name)),
    )
  }
  add('brand', color('brand-contrast'), color('brand'))

  const hover =
    Number.parseFloat(
      percentages(tokens['button-filled-hover-brightness'], tokens),
    ) / 100
  add('filled button', color('button-filled-text'), color('button-filled-bg'))
  add(
    'filled button, hovered',
    color('button-filled-text'),
    color('button-filled-hover-bg'),
    hover,
  )
  // The Delete button of DeleteDialog, which sets these on the button itself
  const destructive = {
    ...tokens,
    ...Object.fromEntries(
      Object.entries(destructiveButtonStyle).map(([name, value]) => [
        name.replace('--ui-', ''),
        value,
      ]),
    ),
  }
  add(
    'delete button, hovered',
    colorOf(destructive['button-filled-text'], destructive),
    colorOf(destructive['button-filled-hover-bg'], destructive),
    Number.parseFloat(destructive['button-filled-hover-brightness']) / 100,
  )
  add(
    'pressed toggle',
    color('toggle-pressed-text'),
    onSurface('toggle-pressed-bg'),
  )
  // Text without a fill of its own
  for (const background of ['surface', 'surface-raised']) {
    add(`error text on ${background}`, color('error'), color(background))
  }
  add(
    'open outlined button',
    mix(color('button-outlined-text'), color('contrast'), 0.8),
    onSurface('active'),
  )
  add('tonal button', color('button-tonal-text'), onSurface('button-tonal-bg'))
  add('tooltip', color('on-surface-variant'), color('surface-variant'))

  const neutral = chipColorStyle('neutral')
  add(
    'neutral filled chip',
    colorOf(neutral['--ui-chip-on-color'], tokens),
    onSurface('on-surface'),
  )
  return result
}

function tooLow(list: [string, number][]): string[] {
  return list
    .filter(([, ratio]) => ratio < MIN_CONTRAST)
    .map(([name, ratio]) => `${name}: ${ratio.toFixed(2)}:1`)
}

describe('contrast of the text on filled controls', () => {
  it('has the shaded hover that is computed here', () => {
    const shade = 'shadow-[inset_0_0_0_100vmax_rgb(0_0_0/0.06)]'
    expect(chipInteractiveClasses).toContain(`data-pressed:hover`)
    expect(chipInteractiveClasses).toContain(shade)
    expect(chipFilledHoverClasses).toContain(shade)
  })

  it('has the same text colours in the Vuetify themes', () => {
    for (const theme of THEMES) {
      const tokens = tokensOf('material', theme)
      const colors = VUETIFY_THEMES[theme].colors
      for (const name of FILLS) {
        const token = name === 'primary' ? 'brand-contrast' : `on-${name}`
        expect(colors[`on-${name}`], `${theme} ${name}`).toBe(tokens[token])
      }
    }
  })

  for (const preset of PRESET_NAMES) {
    for (const theme of THEMES) {
      it(`is at least ${MIN_CONTRAST}:1 in ${preset} ${theme}`, () => {
        expect(tooLow(pairs(tokensOf(preset, theme)))).toEqual([])
      })
    }
  }

  it('is at least 4.5:1 for any brand colour, hovered or not', () => {
    const failures: string[] = []
    const steps = [0, 51, 102, 153, 204, 255]
    for (const r of steps) {
      for (const g of steps) {
        for (const b of steps) {
          const light = `#${[r, g, b]
            .map((c) => c.toString(16).padStart(2, '0'))
            .join('')}`
          const palette = generateBrandPalette({
            primary: { light },
            secondary: { light },
          })
          const css = brandPaletteCss(palette)
          for (const theme of THEMES) {
            const block = css
              .split('}')
              .find((part) => part.includes(`.v-theme--${theme}`))!
            const tokens = {
              ...tokensOf('material', theme),
              ...declarations(block.slice(block.lastIndexOf('{') + 1)),
            }
            failures.push(
              ...tooLow(
                pairs(tokens).filter(([name]) =>
                  /^(brand|primary|secondary|filled button|pressed toggle)/.test(
                    name,
                  ),
                ),
              ).map((failure) => `${light} ${theme} ${failure}`),
            )
          }
        }
      }
    }
    expect(failures).toEqual([])
  })
})
