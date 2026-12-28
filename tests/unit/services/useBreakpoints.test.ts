// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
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
