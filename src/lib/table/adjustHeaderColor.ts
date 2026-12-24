import {
  adjustMarkColor,
  type ColorContrast,
  type MarkColorContext,
  type ThemeMode,
} from '@deltares/fews-web-oc-charts'

const ELEMENT_DEPENDENT_KEYWORDS = new Set([
  'currentcolor',
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
  'accentcolor',
  'accentcolortext',
  'activetext',
  'buttonborder',
  'buttonface',
  'buttontext',
  'canvas',
  'canvastext',
  'field',
  'fieldtext',
  'graytext',
  'highlight',
  'highlighttext',
  'linktext',
  'mark',
  'marktext',
  'selecteditem',
  'selecteditemtext',
  'visitedtext',
  'activeborder',
  'activecaption',
  'appworkspace',
  'background',
  'buttonhighlight',
  'buttonshadow',
  'captiontext',
  'inactiveborder',
  'inactivecaption',
  'inactivecaptiontext',
  'infobackground',
  'infotext',
  'menu',
  'menutext',
  'scrollbar',
  'threeddarkshadow',
  'threedface',
  'threedhighlight',
  'threedlightshadow',
  'threedshadow',
  'window',
  'windowframe',
  'windowtext',
])

function isElementDependentColor(value: string): boolean {
  const lower = value.toLowerCase()
  if (lower.includes('var(') || lower.includes('light-dark(')) return true
  if (ELEMENT_DEPENDENT_KEYWORDS.has(lower)) return true
  // System colors or currentColor can also appear inside color-mix()
  return (
    lower.includes('color-mix(') &&
    (lower.includes('currentcolor') ||
      lower.includes('canvas') ||
      lower.includes('button') ||
      lower.includes('field') ||
      lower.includes('highlight'))
  )
}

function resolveColorOnElement(value: string, element: Element): string {
  const trimmed = value.trim()
  if (!trimmed || !isElementDependentColor(trimmed)) return trimmed
  if (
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
 * Resolves the plot background and tooltip background CSS tokens for
 * `adjustMarkColor` so series colours outside a v5 plot (such as table headers)
 * match the adjusted line colours inside the plot.
 */
export function resolveChartColorContext(
  theme: ThemeMode,
  colorContrast: ColorContrast,
  element?: Element | null,
): MarkColorContext {
  const target =
    element === undefined
      ? typeof document === 'undefined'
        ? null
        : document.documentElement
      : element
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
  }
}

/**
 * Adjusts a series colour for contrast using the charts library's
 * `adjustMarkColor`. Element-dependent CSS values are resolved when an element
 * is supplied; any failure keeps the original colour.
 */
export function adjustTableHeaderColor(
  color: string | undefined,
  context: MarkColorContext,
  element?: Element | null,
): string | undefined {
  if (!color || context.colorContrast === 'none') return color
  const target =
    element === undefined
      ? typeof document === 'undefined'
        ? null
        : document.documentElement
      : element
  const resolvedColor = target
    ? resolveColorOnElement(color, target) || color
    : color
  try {
    return adjustMarkColor(resolvedColor, context)
  } catch {
    return color
  }
}
