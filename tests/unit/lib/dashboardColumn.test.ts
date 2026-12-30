import { describe, expect, it } from 'vite-plus/test'
import {
  columnPanelStyle,
  getColumnHeights,
  getColumnPlace,
  getColumnTops,
  getScrollTop,
  isGridTooNarrow,
  type ColumnContent,
} from '@/lib/dashboard/column'

describe('isGridTooNarrow', () => {
  it.each([
    ['four columns on a tablet', 820, [200, 200, 200, 200], false],
    ['two columns with room', 767, [380, 380], false],
    ['two columns without', 600, [296, 296], true],
    ['one narrow panel next to a wide one', 767, [500, 260], true],
    ['one column on the narrowest phone', 320, [312], false],
    ['a panel that the style sheet hides', 390, [382, 0], false],
    ['no panels', 390, [], false],
  ])('%s', (_, width, panels, expected) => {
    expect(isGridTooNarrow(width, panels)).toBe(expected)
  })
})

it('is too narrow when panels that nearly fit are cut off', () => {
  // One below the other, and next to each other
  const grid = (width: number, canScroll = false) => ({ width, canScroll })
  expect(isGridTooNarrow(360, [300, 300], grid(360))).toBe(false)
  expect(isGridTooNarrow(360, [300, 300], grid(604))).toBe(true)
  expect(isGridTooNarrow(360, [300, 300], grid(604, true))).toBe(true)
})

it('is too narrow when wide panels are out of reach', () => {
  const grid = (width: number, canScroll = false) => ({ width, canScroll })
  expect(isGridTooNarrow(390, [400, 400], grid(804))).toBe(true)
  // Not when it scrolls itself, or when only a padding is cut off
  expect(isGridTooNarrow(390, [400, 400], grid(804, true))).toBe(false)
  expect(isGridTooNarrow(390, [390], grid(400))).toBe(false)
  expect(isGridTooNarrow(768, [500, 500], grid(1004))).toBe(false)
})

describe('getColumnHeights', () => {
  const half: ColumnContent = { kind: 'half' }
  const heights = (contents: ColumnContent[], area: number) =>
    getColumnHeights(contents, area)

  it('shows two charts or maps and a piece of the next panel', () => {
    expect(heights([half, half, half], 700)).toEqual([322, 322, 322])
  })

  it('gives charts what they need, up to a piece of the next panel', () => {
    const charts = (height?: number): ColumnContent => ({
      kind: 'charts',
      height,
    })
    expect(heights([charts(), half], 700)[0]).toBe(322)
    expect(heights([charts(560), half], 700)[0]).toBe(560)
    expect(heights([charts(2000), half], 700)[0]).toBe(652)
  })

  it('gives a text its own height, within limits', () => {
    const text = (height?: number): ColumnContent => ({ kind: 'text', height })
    expect(heights([text()], 700)).toEqual([240])
    expect(heights([text(400)], 700)).toEqual([400])
    expect(heights([text(5000), half], 700)[0]).toBe(652)
  })

  it('has no panel that ends just at the bottom', () => {
    const area = 700
    // Lower where it can be, else cut off
    const lower = heights([half, { kind: 'text', height: 370 }, half], area)
    expect(lower[0] + 4 + lower[1]).toBeLessThanOrEqual(area - 48)
    const least = heights([half, half, half], 500)
    expect(least[0]).toBe(240)
    expect(least[0] + 4 + least[1]).toBeGreaterThan(500 + 4)
  })

  it('keeps the least height in a low window', () => {
    expect(heights([half, half, half], 200)).toEqual([240, 240, 240])
  })
})

describe('a panel that is not shown', () => {
  const hidden: ColumnContent = { kind: 'half', isHidden: true }
  const half: ColumnContent = { kind: 'half' }

  it('takes no height, nor a gap', () => {
    expect(getColumnHeights([hidden, half, hidden], 700)).toEqual([0, 322, 0])
    expect(getColumnTops([0, 300, 0, 240])).toEqual([0, 0, 304, 304])
  })

  it('is not the next panel of which a piece is seen', () => {
    // The second one ends just at the bottom, and is made lower for a next one
    const text: ColumnContent = { kind: 'text', height: 370 }
    expect(getColumnHeights([half, text, half], 700)[1]).toBeLessThan(370)
    expect(getColumnHeights([half, text, hidden], 700)).toEqual([322, 370, 0])
  })

  it('is never the place', () => {
    const heights = [0, 300, 0, 240]
    expect(getColumnPlace(heights, 0).index).toBe(1)
    expect(getColumnPlace(heights, 310)).toEqual({ index: 3, offset: 6 })
  })
})

describe('the place in the column', () => {
  const heights = [300, 240, 400]

  it('knows where each panel starts', () => {
    expect(getColumnTops(heights)).toEqual([0, 304, 548])
  })

  it('stays with the panel when the heights change', () => {
    const place = getColumnPlace(heights, 344)
    expect(place).toEqual({ index: 1, offset: 40 })
    expect(getScrollTop(heights, place)).toBe(344)
    expect(getScrollTop([500, 240, 400], place)).toBe(544)
    // Not past a panel that is lower now
    expect(getScrollTop([500, 30, 400], place)).toBe(534)
  })

  it('is the start without panels', () => {
    expect(getColumnPlace([], 100)).toEqual({ index: 0, offset: 100 })
    expect(getScrollTop([], { index: 0, offset: 100 })).toBe(0)
  })
})

it('wins from a style sheet with !important', () => {
  const style = Object.values(columnPanelStyle(300))
  expect(style).toContain('0 0 300px !important')
  expect(style.every((value) => String(value).endsWith('!important'))).toBe(
    true,
  )
})
