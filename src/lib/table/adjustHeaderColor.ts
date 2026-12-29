import {
  adjustMarkColor,
  type ColorContrast,
  type MarkColorContext,
  type ThemeMode,
} from '@deltares/fews-web-oc-charts'

// Colours that mean the same everywhere. Anything else, such as a variable,
// a system colour or currentColor, is left to the browser to resolve.
const LITERAL_COLOR = /^(?:#[\da-f]+|(?:rgb|hsl)a?\([\d\s.,%/+-]+\))$/i

export function resolveColorOnElement(
  value: string,
  element?: Element | null,
): string {
  const trimmed = value.trim()
  if (!trimmed || LITERAL_COLOR.test(trimmed)) return trimmed
  if (
    !element ||
    typeof document === 'undefined' ||
    typeof getComputedStyle !== 'function'
  ) {
    return trimmed
  }
  const probe = document.createElement('span')
  probe.style.display = 'none'
  probe.style.backgroundColor = trimmed
  if (!probe.style.backgroundColor) return trimmed
  element.append(probe)
  try {
    const computed = getComputedStyle(probe).backgroundColor.trim()
    if (!computed) return trimmed
    // An undefined custom property falls back to initial transparent; keep an
    // explicit transparent value, treat unresolved variables as unset.
    if (
      computed === 'rgba(0, 0, 0, 0)' &&
      trimmed.toLowerCase() !== 'transparent'
    ) {
      return ''
    }
    return computed
  } finally {
    probe.remove()
  }
}

function readResolvedChartProperty(element: Element, property: string): string {
  if (typeof getComputedStyle !== 'function') return ''
  const raw = getComputedStyle(element).getPropertyValue(property).trim()
  if (!raw) return ''
  return resolveColorOnElement(raw, element)
}

/**
 * What a v5 plot draws `currentColor` with: its foreground, which the chart
 * containers set to the muted text colour.
 */
const PLOT_CURRENT_COLOR = 'var(--fews-chart-foreground, var(--ui-muted))'

/**
 * The tint a v5 plot draws after the Now line, from where the plot takes it.
 * The chart containers set the plot accent to `--ui-primary`; without an
 * opacity the library uses that of the plot.
 */
function readFutureTint(element: Element): MarkColorContext['futureTint'] {
  const color =
    readResolvedChartProperty(element, '--fews-chart-future-tint') ||
    readResolvedChartProperty(element, '--ui-primary') ||
    undefined
  const opacity = getComputedStyle(element)
    .getPropertyValue('--fews-chart-future-tint-opacity')
    .trim()
  if (!opacity) return { color }
  const scale = opacity.endsWith('%') ? 100 : 1
  return { color, opacity: Number.parseFloat(opacity) / scale }
}

function colorTarget(element: Element | null | undefined): Element | null {
  if (element !== undefined) return element
  return typeof document === 'undefined' ? null : document.documentElement
}

/**
 * Resolves the plot background and tooltip background CSS tokens for
 * `adjustMarkColor` so series colours outside a v5 plot (such as table headers)
 * match the adjusted line colours inside the plot. `hasFutureTint` says that
 * the plot tints its background after the Now line.
 */
export function resolveChartColorContext(
  theme: ThemeMode,
  colorContrast: ColorContrast,
  element?: Element | null,
  hasFutureTint = false,
): MarkColorContext {
  const target = colorTarget(element)
  if (!target) {
    return { theme, background: '', colorContrast }
  }
  const background =
    readResolvedChartProperty(target, '--fews-chart-background') ||
    readResolvedChartProperty(target, '--canvas-fill')
  const tooltipBackground =
    readResolvedChartProperty(target, '--fews-chart-tooltip-background') ||
    undefined
  return {
    theme,
    background,
    tooltipBackground,
    colorContrast,
    ...(hasFutureTint && { futureTint: readFutureTint(target) }),
  }
}

/**
 * The colour a v5 plot draws a series colour with, using the charts library's
 * `adjustMarkColor` for contrast. Element-dependent CSS values are resolved when
 * an element is supplied; any failure keeps the original colour.
 */
export function adjustTableHeaderColor(
  color: string | undefined,
  context: MarkColorContext,
  element?: Element | null,
): string | undefined {
  if (!color) return color
  const isCurrentColor = color.toLowerCase() === 'currentcolor'
  if (context.colorContrast === 'none' && !isCurrentColor) return color

  const source = isCurrentColor ? PLOT_CURRENT_COLOR : color
  const target = colorTarget(element)
  const resolvedColor = target
    ? resolveColorOnElement(source, target) || color
    : color
  try {
    // Returns the colour unchanged when colorContrast is none
    return adjustMarkColor(resolvedColor, context)
  } catch {
    return color
  }
}
