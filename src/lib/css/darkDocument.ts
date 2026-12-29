/*
 * Whether a document that the WebOC shows has a dark background of its own.
 * It looks at the result and not at the rules: a document with rules for
 * `prefers-color-scheme` is only dark when the browser applies them.
 */

/** WCAG relative luminance below which a background is dark, about #7c7c7c */
const DARK_LUMINANCE = 0.2

const SIZE = 16

/**
 * Whether the page in a frame is dark. A document of another origin cannot be
 * read (`null`), and in the viewer of the browser for a PDF or an image the
 * background says nothing about the paper: both count as white paper.
 */
export function isDarkDocument(doc: Document | null | undefined): boolean {
  const view = doc?.defaultView
  const root = doc?.documentElement
  if (!view || !root || !isPage(doc.contentType)) return false
  // As the browser paints them: the body is on top of the root element
  const layers = [root, doc.body]
    .filter((element) => !!element)
    .map((element) => view.getComputedStyle(element).backgroundColor)
  return isDark((context) => {
    for (const color of [getCanvasColor(root, view), ...layers]) {
      context.fillStyle = color
      context.fillRect(0, 0, SIZE, SIZE)
    }
  })
}

/** Whether a CSS colour is dark, on white where it is translucent */
export function isDarkColor(color: string): boolean {
  return isDark((context) => {
    context.fillStyle = color
    context.fillRect(0, 0, SIZE, SIZE)
  })
}

/** Whether an image is dark as a whole, like a plot on a black background */
export function isDarkImage(image: HTMLImageElement): boolean {
  return isDark((context) => context.drawImage(image, 0, 0, SIZE, SIZE))
}

function isPage(contentType: string): boolean {
  return /(?:^text\/)|html|xml|json/.test(contentType)
}

/**
 * The colour behind the page, which is dark with `color-scheme: dark`, also
 * when a `<meta>` element says so.
 */
function getCanvasColor(root: HTMLElement, view: Window): string {
  const probe = root.ownerDocument.createElement('span')
  // The page can have rules for every element of this kind
  probe.style.setProperty('color', 'Canvas', 'important')
  root.append(probe)
  const { color } = view.getComputedStyle(probe)
  probe.remove()
  return color
}

/** Whether the mean of what is drawn, on white, is dark */
function isDark(draw: (context: CanvasRenderingContext2D) => void): boolean {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return false
  context.fillStyle = '#fff'
  context.fillRect(0, 0, SIZE, SIZE)
  try {
    draw(context)
    const { data } = context.getImageData(0, 0, SIZE, SIZE)
    let sum = 0
    for (let i = 0; i < data.length; i += 4) {
      sum +=
        0.2126 * toLinear(data[i]) +
        0.7152 * toLinear(data[i + 1]) +
        0.0722 * toLinear(data[i + 2])
    }
    return sum / (data.length / 4) < DARK_LUMINANCE
  } catch {
    // An image of another origin cannot be read
    return false
  }
}

function toLinear(channel: number): number {
  const value = channel / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}
