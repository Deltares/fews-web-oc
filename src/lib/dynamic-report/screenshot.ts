import type { Map as MapLibreMap } from 'maplibre-gl'
import { convertSvgElementToImage, createExportableSvgElement } from '@/lib/svg'

export interface ScreenshotOptions {
  /** Exact output width; takes precedence over the maximum dimension. */
  width?: number
  maxDimension?: number
  renderTimeoutMs?: number
  legend?: HTMLElement
  /** Whether the map still shows what the picture is for, when it is drawn */
  isCurrent?: () => boolean
  chart?: {
    svg: SVGSVGElement
    css: string
    width: number
    height: number
  }
}

export const DEFAULT_MAX_SCREENSHOT_DIMENSION = 1920
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'

type CaptureMap = Pick<
  MapLibreMap,
  'getCanvas' | 'loaded' | 'on' | 'off' | 'triggerRepaint'
>

export async function captureNodeScreenshot(
  map: CaptureMap,
  options: ScreenshotOptions = {},
): Promise<Blob> {
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_SCREENSHOT_DIMENSION
  const timeoutMs = options.renderTimeoutMs ?? 10000
  validateScreenshotOptions(maxDimension, options.width, timeoutMs)
  if (!map.loaded()) {
    throw new Error('The map is not ready for a screenshot')
  }

  const mapCanvas = map.getCanvas()
  const mapWidth = mapCanvas.width
  const mapHeight = mapCanvas.height
  if (mapWidth <= 0 || mapHeight <= 0) {
    throw new Error('The map has no visible screenshot area')
  }

  const chart = options.chart
  const chartHeight = getChartHeight(chart, mapWidth)
  const scale =
    options.width !== undefined
      ? options.width / mapWidth
      : Math.min(1, maxDimension / Math.max(mapWidth, mapHeight + chartHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(mapWidth * scale))
  canvas.height = Math.max(1, Math.round((mapHeight + chartHeight) * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not create screenshot canvas')

  const chartImage = chart
    ? await convertSvgElementToImage(
        createExportableSvgElement(chart.svg, chart.css),
        [canvas.width, Math.max(1, Math.round(chartHeight * scale))],
      )
    : undefined
  const legend = options.legend
  const legendBounds = legend?.getBoundingClientRect()
  const mapBounds = mapCanvas.getBoundingClientRect()
  const legendImage =
    legend && legendBounds
      ? await createLegendImage(legend, legendBounds)
      : undefined
  if (legendImage && (mapBounds.width <= 0 || mapBounds.height <= 0)) {
    throw new Error('The map legend has no visible screenshot area')
  }

  await new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>
    const cleanup = () => {
      clearTimeout(timer)
      map.off('render', onRender)
    }
    const onRender = () => {
      cleanup()
      try {
        if (!map.loaded()) {
          throw new Error('The map is not ready for a screenshot')
        }
        if (options.isCurrent && !options.isCurrent()) {
          throw new Error('The map changed during the capture')
        }
        context.drawImage(
          mapCanvas,
          0,
          0,
          canvas.width,
          Math.round(mapHeight * scale),
        )
        resolve()
      } catch (error) {
        reject(error)
      }
    }
    timer = setTimeout(() => {
      cleanup()
      reject(new Error('Timed out waiting for the map to render'))
    }, timeoutMs)
    try {
      map.on('render', onRender)
      map.triggerRepaint()
    } catch (error) {
      cleanup()
      reject(error)
    }
  })

  if (legendImage && legendBounds) {
    const scaleX = canvas.width / mapBounds.width
    const scaleY = Math.round(mapHeight * scale) / mapBounds.height
    const area = placeLegend(legendImage, legendBounds, mapBounds)
    context.drawImage(
      legendImage.image,
      area.left * scaleX,
      area.top * scaleY,
      area.width * scaleX,
      area.height * scaleY,
    )
  }

  if (chartImage) {
    context.drawImage(
      chartImage,
      0,
      Math.round(mapHeight * scale),
      canvas.width,
      canvas.height - Math.round(mapHeight * scale),
    )
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not encode screenshot as PNG'))
    }, 'image/png')
  })
}

function validateScreenshotOptions(
  maxDimension: number,
  width: number | undefined,
  timeoutMs: number,
): void {
  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    throw new Error('Screenshot maximum dimension must be positive')
  }
  if (width !== undefined && (!Number.isFinite(width) || width <= 0)) {
    throw new Error('Screenshot width must be positive')
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('Screenshot render timeout must be positive')
  }
}

function getChartHeight(
  chart: ScreenshotOptions['chart'],
  mapWidth: number,
): number {
  if (!chart) return 0
  if (
    !Number.isFinite(chart.width) ||
    !Number.isFinite(chart.height) ||
    chart.width <= 0 ||
    chart.height <= 0
  ) {
    throw new Error('The chart has no visible screenshot area')
  }
  return (chart.height * mapWidth) / chart.width
}

interface LegendImage {
  image: HTMLImageElement
  width: number
  height: number
  /** Whether it has more than the legend shows on screen */
  expanded: boolean
}

async function createLegendImage(
  legend: HTMLElement,
  bounds: DOMRect,
): Promise<LegendImage> {
  if (bounds.width <= 0 || bounds.height <= 0) {
    throw new Error('The map legend has no visible screenshot area')
  }
  // A report cannot be scrolled, so it needs the whole legend
  const expanded = legend.scrollHeight > legend.clientHeight
  const icons = await loadIcons(legend)
  const { svg, width, height } = expanded
    ? drawFullLegend(legend, bounds.width, icons)
    : drawLegend(legend, icons)
  const image = await convertSvgElementToImage(svg, [width, height])
  return { image, width, height, expanded }
}

/** The images of the legend as data, by their address */
type Icons = Map<string, string>

/** An image in a picture cannot load anything, so its icons go into it */
async function loadIcons(legend: HTMLElement): Promise<Icons> {
  const sources = new Set(
    [...legend.querySelectorAll('img')].map(({ src }) => src),
  )
  const icons: Icons = new Map()
  await Promise.all(
    [...sources].map(async (src) => {
      try {
        icons.set(src, await toDataUrl(src))
      } catch (error) {
        // The name of the level is next to it
        console.warn('An icon of the map legend is not in the picture', error)
      }
    }),
  )
  return icons
}

async function toDataUrl(src: string): Promise<string> {
  const response = await fetch(src)
  if (!response.ok) throw new Error('Could not load an icon of the map legend')
  const blob = await response.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error as Error)
    reader.readAsDataURL(blob)
  })
}

/**
 * Draws a copy of the legend at its full height. The copy is outside the page
 * and removed at once, so the legend on screen does not change.
 */
function drawFullLegend(legend: HTMLElement, width: number, icons: Icons) {
  const copy = legend.cloneNode(true) as HTMLElement
  copy.setAttribute('aria-hidden', 'true')
  Object.assign(copy.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    bottom: 'auto',
    boxSizing: 'border-box',
    width: `${width}px`,
    maxWidth: 'none',
    maxHeight: 'none',
    overflow: 'visible',
  })
  // Next to the legend, for the same theme and styles
  const parent = legend.parentElement ?? document.body
  parent.append(copy)
  try {
    return drawLegend(copy, icons)
  } finally {
    copy.remove()
  }
}

function drawLegend(legend: HTMLElement, icons: Icons) {
  const bounds = legend.getBoundingClientRect()
  const { width, height } = bounds
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg')
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  appendPlate(svg, legend, width, height)
  for (const source of legend.querySelectorAll('svg')) {
    appendSvg(svg, source, bounds, width, height)
  }
  for (const part of legend.querySelectorAll<HTMLElement>(
    '[data-legend-part]',
  )) {
    appendLine(svg, part, bounds)
  }
  for (const image of legend.querySelectorAll('img')) {
    appendIcon(svg, image, bounds, icons.get(image.src))
  }
  for (const element of legend.querySelectorAll<HTMLElement>(
    '.box, .legend-label, figcaption, p',
  )) {
    if (element.classList.contains('box')) appendBox(svg, element, bounds)
    else appendText(svg, element, bounds)
  }
  return { svg, width, height }
}

/**
 * Where the legend goes on the map, in CSS pixels. A legend with more than is
 * on screen grows upwards from its bottom, then downwards, and is scaled down
 * when it is larger than the map.
 */
function placeLegend(
  { width, height, expanded }: LegendImage,
  legend: DOMRect,
  map: DOMRect,
) {
  const left = legend.left - map.left
  if (!expanded) return { left, top: legend.top - map.top, width, height }
  const fit = Math.min(1, map.width / width, map.height / height)
  const top = legend.bottom - map.top - height * fit
  return {
    left: Math.max(0, Math.min(left, map.width - width * fit)),
    top: Math.max(0, Math.min(top, map.height - height * fit)),
    width: width * fit,
    height: height * fit,
  }
}

/** The background and border behind the legend */
function appendPlate(
  svg: SVGSVGElement,
  legend: HTMLElement,
  width: number,
  height: number,
): void {
  const style = getComputedStyle(legend)
  const background = style.backgroundColor
  if (['', 'transparent', 'rgba(0, 0, 0, 0)'].includes(background)) return
  const border = Number.parseFloat(style.borderTopWidth) || 0
  const plate = document.createElementNS(SVG_NAMESPACE, 'rect')
  plate.setAttribute('x', String(border / 2))
  plate.setAttribute('y', String(border / 2))
  plate.setAttribute('width', String(width - border))
  plate.setAttribute('height', String(height - border))
  plate.setAttribute('rx', String(Number.parseFloat(style.borderRadius) || 0))
  plate.setAttribute('fill', background)
  plate.setAttribute('stroke', border ? style.borderTopColor : 'none')
  plate.setAttribute('stroke-width', String(border))
  svg.appendChild(plate)
}

function appendSvg(
  svg: SVGSVGElement,
  source: SVGSVGElement,
  bounds: DOMRect,
  width: number,
  height: number,
): void {
  const clone = source.cloneNode(true) as SVGSVGElement
  const sources = [source, ...source.querySelectorAll('*')]
  const targets = [clone, ...clone.querySelectorAll('*')]
  sources.forEach((element, index) => {
    const style = getComputedStyle(element)
    const target = targets[index]
    if (!(target instanceof SVGElement)) return
    for (const property of [
      'fill',
      'stroke',
      'stroke-width',
      'font-family',
      'font-size',
      'font-weight',
      'text-anchor',
      'dominant-baseline',
      'opacity',
      'stop-color',
      'stop-opacity',
      'text-shadow',
    ]) {
      target.style.setProperty(property, style.getPropertyValue(property))
    }
  })
  const rect = source.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0) {
    clone.setAttribute('x', String(rect.left - bounds.left))
    clone.setAttribute('y', String(rect.top - bounds.top))
  }
  clone.setAttribute('width', String(rect.width || width))
  clone.setAttribute('height', String(rect.height || height))
  svg.appendChild(clone)
}

/** The line above the second part of the legend */
function appendLine(
  svg: SVGSVGElement,
  element: HTMLElement,
  bounds: DOMRect,
): void {
  const style = getComputedStyle(element)
  const size = Number.parseFloat(style.borderTopWidth) || 0
  if (!size) return
  const rect = element.getBoundingClientRect()
  const line = document.createElementNS(SVG_NAMESPACE, 'rect')
  line.setAttribute('x', String(rect.left - bounds.left))
  line.setAttribute('y', String(rect.top - bounds.top))
  line.setAttribute('width', String(rect.width))
  line.setAttribute('height', String(size))
  line.setAttribute('fill', style.borderTopColor)
  svg.appendChild(line)
}

function appendIcon(
  svg: SVGSVGElement,
  element: HTMLImageElement,
  bounds: DOMRect,
  data: string | undefined,
): void {
  if (!data) return
  const rect = element.getBoundingClientRect()
  const image = document.createElementNS(SVG_NAMESPACE, 'image')
  image.setAttribute('x', String(rect.left - bounds.left))
  image.setAttribute('y', String(rect.top - bounds.top))
  image.setAttribute('width', String(rect.width))
  image.setAttribute('height', String(rect.height))
  image.setAttribute('href', data)
  // The edge that shows a light icon on a light plate
  image.style.filter = getComputedStyle(element).filter
  svg.appendChild(image)
}

function appendBox(
  svg: SVGSVGElement,
  element: HTMLElement,
  bounds: DOMRect,
): void {
  const rect = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  const box = document.createElementNS(SVG_NAMESPACE, 'rect')
  box.setAttribute('x', String(rect.left - bounds.left))
  box.setAttribute('y', String(rect.top - bounds.top))
  box.setAttribute('width', String(rect.width))
  box.setAttribute('height', String(rect.height))
  box.setAttribute('fill', style.backgroundColor)
  box.setAttribute('stroke', style.borderTopColor)
  svg.appendChild(box)
}

function appendText(
  svg: SVGSVGElement,
  element: HTMLElement,
  bounds: DOMRect,
): void {
  const style = getComputedStyle(element)
  for (const line of getTextLines(element)) {
    const text = document.createElementNS(SVG_NAMESPACE, 'text')
    text.setAttribute('x', String(line.left - bounds.left))
    text.setAttribute('y', String(line.top + line.height / 2 - bounds.top))
    text.setAttribute('dominant-baseline', 'central')
    text.setAttribute('fill', style.color)
    text.setAttribute('font-family', style.fontFamily)
    text.setAttribute('font-size', style.fontSize)
    text.setAttribute('font-weight', style.fontWeight)
    text.style.textShadow = style.textShadow
    text.textContent = line.text
    svg.appendChild(text)
  }
}

interface TextLine {
  text: string
  left: number
  top: number
  height: number
}

/** The text of an element as it is wrapped on screen */
function getTextLines(element: HTMLElement): TextLine[] {
  const lines: TextLine[] = []
  const node = element.firstChild
  const range = document.createRange()
  if (node?.nodeType === Node.TEXT_NODE && range.getClientRects) {
    const content = node.textContent ?? ''
    for (let i = 0; i < content.length; i++) {
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const rect = range.getClientRects()[0]
      if (!rect?.width) continue
      const line = lines.at(-1)
      if (line && Math.abs(line.top - rect.top) < rect.height / 2) {
        line.text += content[i]
      } else {
        const { left, top, height } = rect
        lines.push({ text: content[i], left, top, height })
      }
    }
  }
  if (lines.length > 0) return lines
  // Without layout information: one line in the box of the element
  const { left, top, height } = element.getBoundingClientRect()
  return [{ text: element.textContent ?? '', left, top, height }]
}
