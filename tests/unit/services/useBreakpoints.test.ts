// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { nextTick } from 'vue'
import { mockMediaQueries } from './mockMediaQueries'

/** Fresh module, so the shared window size does not leak between tests. */
async function importBreakpoints() {
  vi.resetModules()
  return import('@/services/useBreakpoints')
}

function resize(width: number, height = 800) {
  window.innerWidth = width
  window.innerHeight = height
  window.dispatchEvent(new Event('resize'))
}

afterEach(() => {
  vi.unstubAllGlobals()
  resize(1024, 768)
})

describe('useBreakpoints', () => {
  it.each([
    [0, 'xs'],
    [639, 'xs'],
    [640, 'sm'],
    [767, 'sm'],
    [768, 'md'],
    [1023, 'md'],
    [1024, 'lg'],
    [1279, 'lg'],
    [1280, 'xl'],
    [1535, 'xl'],
    [1536, '2xl'],
    [2560, '2xl'],
  ])('names a %ipx wide window %s', async (width, name) => {
    mockMediaQueries({})
    resize(width)
    const { useBreakpoints } = await importBreakpoints()
    expect(useBreakpoints().name.value).toBe(name)
  })

  it('has the Tailwind breakpoints as thresholds', async () => {
    mockMediaQueries({})
    const { useBreakpoints } = await importBreakpoints()
    expect(useBreakpoints().thresholds).toEqual({
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
      '2xl': 1536,
    })
  })

  it('has the ranges the useDisplay() callers use', async () => {
    mockMediaQueries({})
    resize(700)
    const { useBreakpoints } = await importBreakpoints()
    const screen = useBreakpoints()

    expect(screen.width.value).toBe(700)
    expect(screen.height.value).toBe(800)
    expect(screen.xs.value).toBe(false)
    expect(screen.smAndUp.value).toBe(true)
    expect(screen.mdAndUp.value).toBe(false)
    expect(screen.smAndDown.value).toBe(true)
    expect(screen.mdAndDown.value).toBe(true)
    expect(screen.mobile.value).toBe(true)
  })

  it.each([
    [390, true],
    [767, true],
    [768, false],
    [800, false],
    [1024, false],
    [1280, false],
  ])('is mobile below md (768px): %ipx is %s', async (width, mobile) => {
    mockMediaQueries({})
    resize(width)
    const { useBreakpoints, mobileBreakpoint } = await importBreakpoints()
    expect(mobileBreakpoint).toBe('md')
    expect(useBreakpoints().mobile.value).toBe(mobile)
  })

  it('is mobile below md (768px) and follows resizing', async () => {
    mockMediaQueries({})
    resize(767)
    const { useBreakpoints } = await importBreakpoints()
    const screen = useBreakpoints()
    expect(screen.mobile.value).toBe(true)
    expect(screen.mdAndUp.value).toBe(false)

    resize(768)
    expect(screen.mobile.value).toBe(false)
    expect(screen.mdAndUp.value).toBe(true)
    expect(screen.lgAndUp.value).toBe(false)

    resize(1024)
    expect(screen.mobile.value).toBe(false)
    expect(screen.lgAndUp.value).toBe(true)
    expect(screen.mdAndUp.value).toBe(true)
    expect(screen.smAndDown.value).toBe(false)
    expect(screen.name.value).toBe('lg')

    resize(375)
    expect(screen.xs.value).toBe(true)
    expect(screen.smAndUp.value).toBe(false)
    expect(screen.name.value).toBe('xs')
  })

  it('shares one state between callers', async () => {
    mockMediaQueries({})
    resize(800)
    const { useBreakpoints } = await importBreakpoints()
    const a = useBreakpoints()
    const b = useBreakpoints()
    resize(500)
    expect(a.width.value).toBe(500)
    expect(b.width.value).toBe(500)
  })
})

describe('isLow', () => {
  /** The time a keyboard has to leave the screen after its field */
  const afterKeyboard = () => vi.advanceTimersByTime(500)

  function focusOn(html: string): HTMLElement {
    document.body.innerHTML = html
    const element = document.body.firstElementChild as HTMLElement
    element.focus()
    return element
  }

  beforeEach(() => {
    vi.useFakeTimers()
    mockMediaQueries({ '(pointer: coarse)': true })
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it.each([
    [325, true],
    [499, true],
    [500, false],
    [844, false],
  ])('of a window of %ipx high is %s', async (height, isLow) => {
    resize(1280, height)
    const { useBreakpoints, isLowHeight } = await importBreakpoints()
    expect(useBreakpoints().isLow.value).toBe(isLow)
    expect(isLowHeight(height)).toBe(isLow)
  })

  /** The width and the height of the window change one after the other */
  async function resizeAndWait(width: number, height: number) {
    resize(width, height)
    await nextTick()
  }

  it('follows the window, also with the focus on a button', async () => {
    const { isLow } = (await importBreakpoints()).useBreakpoints()
    focusOn('<button></button>')
    await resizeAndWait(844, 390)
    expect(isLow.value).toBe(true)
    await resizeAndWait(390, 844)
    expect(isLow.value).toBe(false)
  })

  it('does not change for the keyboard of a field', async () => {
    const { isLow } = (await importBreakpoints()).useBreakpoints()
    const field = focusOn('<input />')
    await resizeAndWait(1024, 400)
    expect(isLow.value).toBe(false)

    // The field loses the focus before the keyboard has gone
    field.blur()
    expect(isLow.value).toBe(false)
    await resizeAndWait(1024, 768)
    afterKeyboard()
    expect(isLow.value).toBe(false)
  })

  it('is right after the field when the window stayed low', async () => {
    const { isLow } = (await importBreakpoints()).useBreakpoints()
    const field = focusOn('<input />')
    await resizeAndWait(844, 390)
    field.blur()
    afterKeyboard()
    expect(isLow.value).toBe(true)
  })

  it('keeps a low window low while a field has the focus', async () => {
    await resizeAndWait(844, 390)
    const { isLow } = (await importBreakpoints()).useBreakpoints()
    focusOn('<textarea></textarea>')
    await resizeAndWait(844, 200)
    expect(isLow.value).toBe(true)
  })

  it('becomes low when the screen is turned with the keyboard', async () => {
    await resizeAndWait(390, 844)
    const { isLow } = (await importBreakpoints()).useBreakpoints()
    focusOn('<input />')
    await resizeAndWait(844, 200)
    expect(isLow.value).toBe(true)
    await resizeAndWait(390, 600)
    expect(isLow.value).toBe(false)
  })

  it('becomes low with a mouse, which has no keyboard on the screen', async () => {
    mockMediaQueries({ '(pointer: coarse)': false })
    const { isLow } = (await importBreakpoints()).useBreakpoints()
    focusOn('<input />')
    await resizeAndWait(1024, 400)
    expect(isLow.value).toBe(true)
  })

  it('knows a field in the shadow root of a micro frontend', async () => {
    const { isLow } = (await importBreakpoints()).useBreakpoints()
    const host = focusOn('<div></div>')
    const root = host.attachShadow({ mode: 'open' })
    root.innerHTML = '<input />'
    root.querySelector('input')!.focus()
    await resizeAndWait(1024, 400)
    expect(isLow.value).toBe(false)
  })
})

describe('useInputModality', () => {
  it('reports a mouse', async () => {
    mockMediaQueries({ '(pointer: coarse)': false, '(hover: hover)': true })
    const { useInputModality } = await importBreakpoints()
    const input = useInputModality()
    expect(input.coarsePointer.value).toBe(false)
    expect(input.canHover.value).toBe(true)
  })

  it('reports a finger and follows changes', async () => {
    const media = mockMediaQueries({
      '(pointer: coarse)': true,
      '(hover: hover)': false,
    })
    const { useInputModality, useBreakpoints } = await importBreakpoints()
    const input = useInputModality()
    expect(input.coarsePointer.value).toBe(true)
    expect(input.canHover.value).toBe(false)
    expect(useBreakpoints().coarsePointer.value).toBe(true)

    // e.g. a tablet docked to a keyboard with a trackpad
    media.change('(pointer: coarse)', false)
    media.change('(hover: hover)', true)
    expect(input.coarsePointer.value).toBe(false)
    expect(input.canHover.value).toBe(true)
  })
})
