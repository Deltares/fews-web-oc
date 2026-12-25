import { SvgPropertiesHyphen } from 'csstype'
import type { ChartMarker, ChartMarkerShape } from './types/ChartMarker'

const HEX6_RE = /^#[\da-f]{6}$/i
const HEX3_RE = /^#[\da-f]{3}$/i

/**
 * Converts a FEWS color (typically `#rrggbb`, or a named CSS color) to an RGB/RGBA
 * string with optional alpha without producing `NaN` channels for non-hex names.
 */
function hexToRGB(color: string, alpha?: string | number) {
  // Black and unusable colours stay opaque
  if (color === 'currentColor') return color
  const numericAlpha = alpha === undefined ? undefined : Number(alpha)
  if (HEX6_RE.test(color)) {
    const r = Number.parseInt(color.slice(1, 3), 16)
    const g = Number.parseInt(color.slice(3, 5), 16)
    const b = Number.parseInt(color.slice(5, 7), 16)
    return alpha ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `rgb(${r}, ${g}, ${b})`
  }
  if (HEX3_RE.test(color)) {
    const r = Number.parseInt(color[1] + color[1], 16)
    const g = Number.parseInt(color[2] + color[2], 16)
    const b = Number.parseInt(color[3] + color[3], 16)
    return alpha ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `rgb(${r}, ${g}, ${b})`
  }
  if (
    numericAlpha !== undefined &&
    Number.isFinite(numericAlpha) &&
    numericAlpha < 1
  ) {
    return `color-mix(in srgb, ${color} ${Math.round(numericAlpha * 100)}%, transparent)`
  }
  return color
}

/**
 * The FEWS colour to draw with. Black is the default colour and follows the
 * text colour. So does a value that is not a colour: the chart library refuses
 * it, which would leave the whole chart unavailable.
 */
function fewsColor(color: string | undefined): string {
  if (color === undefined || color === '#000000') return 'currentColor'
  const unusable =
    typeof CSS !== 'undefined' && CSS.supports?.('color', color) === false
  return unusable ? 'currentColor' : color
}

/**
 * Determines the contrast color to a hexadecimal color
 * @param hex - The hexadecimal color code to convert.
 * @returns 'black' or 'white'.
 */
export function getContrastColor(hex: string) {
  const r = Number.parseInt(hex.slice(1, 3), 16),
    g = Number.parseInt(hex.slice(3, 5), 16),
    b = Number.parseInt(hex.slice(5, 7), 16)
  const brightness = (r * 299 + g * 587 + b * 114) / 1000
  return brightness > 128 ? 'black' : 'white'
}

/**
 * Converts the FEWS line properties to SVG style properties.
 * @param item - The FEWS line style properties.
 * @returns The SVG style properties.
 */
export function cssStyleFromFewsLine(item: {
  lineStyle?: string
  lineWidth?: number
  color?: string
  opaquenessPercentage?: number
}): SvgPropertiesHyphen {
  let style: SvgPropertiesHyphen = {}

  style['fill'] = 'none'
  const re =
    /(?<lineStyle>none|solid|dashed|dashdot|dotted)(;(?<lineWidth>thick))?/
  if (item.lineStyle !== undefined) {
    const matches = re.exec(item.lineStyle)
    if (matches?.groups?.lineStyle !== undefined) {
      style = {
        ...style,
        ...cssStyleFromFewsLineStyle(matches.groups.lineStyle),
      }
    }
    if (item.lineWidth) {
      style = {
        ...style,
        'stroke-width': `${item.lineWidth}`,
      }
    } else if (matches?.groups?.lineWidth !== undefined) {
      style = {
        ...style,
        ...cssStyleFromFewsLineWidth(matches.groups.lineWidth),
      }
    }
  }
  const alpha = item.opaquenessPercentage ? item.opaquenessPercentage / 100 : 1
  style.stroke = hexToRGB(fewsColor(item.color), alpha)
  return style
}

/**
 * Converts FEWS area properties to SVG CSS styles.
 * @param item - The FEWS area properties.
 * @returns The SVG CSS styles.
 */
export function cssStyleFromFewsArea(item: {
  lineStyle?: string
  color?: string
  opaquenessPercentage?: number
}): SvgPropertiesHyphen {
  let style: SvgPropertiesHyphen = {}

  style['fill'] = 'none'
  const re =
    /(?<lineStyle>none|solid|dashed|dashdot|dotted)(;(?<lineWidth>thick))?/
  if (item.lineStyle !== undefined) {
    const matches = re.exec(item.lineStyle)
    if (matches?.groups?.lineWidth !== undefined) {
      style = {
        ...style,
        ...cssStyleFromFewsLineStyle(matches.groups.lineStyle),
      }
    }
    if (matches?.groups?.lineWidth !== undefined) {
      style = {
        ...style,
        ...cssStyleFromFewsLineWidth(matches.groups.lineWidth),
      }
    }
  }
  const alpha = item.opaquenessPercentage ? item.opaquenessPercentage / 100 : 1
  style.fill = hexToRGB(fewsColor(item.color), alpha)
  return style
}

/**
 * Converts FEWS bar properties to SVG CSS styles.
 * @param item - The FEWS area properties.
 * @returns The SVG CSS styles.
 */
export function cssStyleFromFewsBar(item: {
  lineStyle?: string
  color?: string
  opaquenessPercentage?: number
}): SvgPropertiesHyphen {
  const style = cssStyleFromFewsArea(item)
  style['shape-rendering'] = 'crispEdges'
  return style
}

/**
 * Converts a FEWS line style to CSS style properties for an SVG element.
 * @param lineStyle - The FEWS line style to convert.
 * @returns The CSS style properties for the SVG element.
 */
function cssStyleFromFewsLineStyle(lineStyle: string): SvgPropertiesHyphen {
  const style: SvgPropertiesHyphen = {}
  switch (lineStyle) {
    case 'dashed':
      style['stroke-dasharray'] = '5 5'
      break
    case 'dashdot':
      style['stroke-dasharray'] = '5 5 1 5'
      break
    case 'dotted':
      style['stroke-dasharray'] = '2 3'
      style['stroke-linecap'] = 'round'
      break
    case 'none':
    case 'solid':
    default:
      break
  }
  return style
}

/**
 * Converts a FEWS line width value to an SVG style object.
 * @param lineWidth - The line width value from FEWS.
 * @returns The SVG style object with the converted line width.
 */
function cssStyleFromFewsLineWidth(lineWidth: string): SvgPropertiesHyphen {
  const style: SvgPropertiesHyphen = {}
  style['stroke-width'] = lineWidth === 'thick' ? '2px' : '1px'
  return style
}

/**
 * Converts a FEWS marker object to CSS styles for an SVG element.
 * @param item - The FEWS marker object.
 * @returns The CSS styles for the SVG element.
 */
export function cssStyleFromFewsMarker(item: {
  markerStyle?: string
  color?: string
}): SvgPropertiesHyphen {
  const color = fewsColor(item.color)
  const style: SvgPropertiesHyphen = {
    stroke: color,
    fill: color,
  }
  return style
}

/**
 * Converts a FEWS style string to a chart marker symbol.
 * @param style - The FEWS style string.
 * @param pointSize - The size of the marker symbol.
 * @returns The symbol options for the chart marker.
 */
export function chartMarkerFromFews(
  style: string,
  markerSize: number = 3,
): ChartMarker {
  let shape: ChartMarkerShape = 'circle'
  const marker: ChartMarker = {
    shape,
    size: markerSize ** 2,
    skip: 1,
  }
  switch (style) {
    case 'none':
      break
    case 'diamond':
      shape = 'diamond'
      break
    case 'square':
      shape = 'square'
      break
    case 'triangleup':
      shape = 'triangle-up'
      break
    case 'triangledown':
      shape = 'triangle-down'
      break
    case 'x':
      shape = 'wye'
      break
    case '+':
      shape = 'cross'
      break
    case 'rectangle':
      shape = 'rectangle'
      break
  }
  marker.shape = shape
  return marker
}

export const markerStyles = [
  { label: 'None', value: 'none', icon: 'mdi-border-none-variant' },
  { label: 'Circle', value: 'circle', icon: 'mdi-circle' },
  { label: 'Diamond', value: 'diamond', icon: 'mdi-cards-diamond' },
  { label: 'Square', value: 'square', icon: 'mdi-square' },
  { label: 'Triangle Up', value: 'triangleup', icon: 'mdi-triangle' },
  { label: 'Cross', value: 'x', icon: 'mdi-close' },
  { label: 'Plus', value: '+', icon: 'mdi-plus' },
]

export const lineStyles = [
  { label: 'None', value: 'none' },
  { label: 'Solid', value: 'solid' },
  { label: 'Dashed', value: 'dashed' },
  { label: 'Dashdot', value: 'dashdot' },
  { label: 'Dotted', value: 'dotted' },
  { label: 'Bar', value: 'bar' },
  { label: 'Area', value: 'area' },
]
