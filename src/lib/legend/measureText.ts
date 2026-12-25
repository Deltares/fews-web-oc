import type { MeasureText } from '@/lib/legend/colourBarLayout'

let context: CanvasRenderingContext2D | null | undefined

/** Measures text in the font of an element */
export function textMeasurer(element?: Element): MeasureText {
  context ??= document.createElement('canvas').getContext('2d')
  const style = element && getComputedStyle(element)
  const font = style
    ? `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    : ''
  return (text) => {
    // Without a canvas, e.g. in unit tests: an estimate
    if (!context) return text.length * 7
    context.font = font
    return context.measureText(text).width
  }
}
