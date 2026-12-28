// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { createPrintCss, printDynamicReport } from '@/lib/dynamic-report/print'
import {
  createDynamicReportStyleSheets,
  setColorScheme,
} from '@/lib/dynamic-report/styles'

vi.mock('@/lib/dynamic-report/styles', () => ({
  createDynamicReportStyleSheets: vi.fn(async () => ({
    styleSheets: [],
    failedCount: 0,
  })),
  resolveCssUrls: (css: string) => css,
  setColorScheme: vi.fn(),
}))
vi.mock('@/lib/fews-config', () => ({
  getResourcesStaticUrl: () => 'https://fews.example/resources/',
}))

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
})

describe('printDynamicReport', () => {
  it('uses report fonts for CSS page margin boxes', () => {
    const css = createPrintCss('Forecast "report"\nUTC', 'Arial, sans-serif')
    expect(css).toContain('@top-center')
    expect(css).toContain('content: "Forecast \\"report\\" UTC"')
    expect(css).toContain('counter(page) " out of " counter(pages)')
    expect(css.match(/font-family: Arial, sans-serif;/g)).toHaveLength(2)
    expect(css).toContain('font-size: 10pt')
    expect(css).toContain('overflow: visible !important')
    expect(css).toContain('height: auto !important')
    expect(css).toContain('margin: 20mm 0')
    expect(css).toContain('@page :first')
    expect(css).toContain('margin-top: 0')
    expect(css).toContain('content: none')
  })
  it('reports blocked popups', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    await expect(printDynamicReport('<p>report</p>', 'report')).rejects.toThrow(
      'blocked',
    )
  })

  it('applies shared print styles to WebOC-styled reports', async () => {
    const application = document.createElement('div')
    const previousSheets = Object.getOwnPropertyDescriptor(
      document,
      'adoptedStyleSheets',
    )
    Object.defineProperty(document, 'adoptedStyleSheets', {
      configurable: true,
      value: [],
    })
    application.className = 'v-application d-flex h-100'
    document.body.appendChild(application)
    const target = document.implementation.createHTMLDocument()
    Object.defineProperty(target, 'fonts', {
      value: { ready: Promise.resolve() },
    })
    const replaceSync = vi.fn()
    const tab = {
      document: target,
      CSSStyleSheet: class {
        replaceSync = replaceSync
      },
      closed: false,
      getComputedStyle: vi.fn(() => ({ fontFamily: 'Arial, sans-serif' })),
      focus: vi.fn(),
      print: vi.fn(),
      close: vi.fn(),
    }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    try {
      await printDynamicReport(
        '<title>Forecast Bulletin</title><meta name="fews-dynamic-report-styling" content="weboc"><p>Report content</p>',
        'filename',
      )
      expect(target.title).toBe('Forecast Bulletin')
      expect(target.body.className).toBe('')
      expect(target.body.textContent).toBe('Report content')
      expect(target.querySelector('header, footer')).toBeNull()
      expect(replaceSync).toHaveBeenLastCalledWith(
        createPrintCss('Forecast Bulletin', 'Arial, sans-serif'),
      )
      expect(createDynamicReportStyleSheets).toHaveBeenLastCalledWith(
        [],
        tab.CSSStyleSheet,
        false,
      )
      expect(setColorScheme).toHaveBeenLastCalledWith([], 'light')
      expect(tab.print).toHaveBeenCalledOnce()
    } finally {
      application.remove()
      if (previousSheets) {
        Object.defineProperty(document, 'adoptedStyleSheets', previousSheets)
      } else {
        Reflect.deleteProperty(document, 'adoptedStyleSheets')
      }
    }
  })

  it('prints sanitized report HTML in a new tab after fonts are ready and leaves it open', async () => {
    const target = document.implementation.createHTMLDocument()
    const replaceSync = vi.fn()
    let ready!: () => void
    Object.defineProperty(target, 'fonts', {
      value: {
        ready: new Promise<void>((resolve) => {
          ready = resolve
        }),
      },
    })
    const tab = {
      document: target,
      CSSStyleSheet: class {
        replaceSync = replaceSync
      },
      closed: false,
      opener: window,
      focus: vi.fn(),
      print: vi.fn(),
      close: vi.fn(),
    }
    const open = vi
      .spyOn(window, 'open')
      .mockReturnValue(tab as unknown as Window)
    vi.mocked(createDynamicReportStyleSheets).mockResolvedValueOnce({
      styleSheets: [{} as CSSStyleSheet],
      failedCount: 0,
    })
    const result = printDynamicReport(
      '<meta name="fews-dynamic-report-styling" content="isolated"><style media="print">@page { @top-left { content: "Governorate: Kafr El Sheikh"; } @bottom-center { content: "Page " counter(page); } }</style><p>Edited report</p><script>alert(1)</script>',
      'Report',
    )
    await vi.waitFor(() =>
      expect(target.body.textContent).toBe('Edited report'),
    )
    expect(tab.print).not.toHaveBeenCalled()
    ready()
    await result
    expect(open).toHaveBeenCalledWith('about:blank', '_blank')
    expect(target.title).toBe('Report')
    expect(target.querySelector('script')).toBeNull()
    expect(tab.opener).toBeNull()
    expect(createDynamicReportStyleSheets).toHaveBeenLastCalledWith(
      [
        {
          type: 'inline',
          css: '@page { @top-left { content: "Governorate: Kafr El Sheikh"; } @bottom-center { content: "Page " counter(page); } }',
        },
      ],
      tab.CSSStyleSheet,
      false,
    )
    expect(replaceSync).not.toHaveBeenCalled()
    expect(tab.print).toHaveBeenCalledOnce()
    expect(tab.close).not.toHaveBeenCalled()
  })

  it('prints a report without a style sheet that failed, and says so', async () => {
    const target = document.implementation.createHTMLDocument()
    Object.defineProperty(target, 'fonts', {
      value: { ready: Promise.resolve() },
    })
    const tab = {
      document: target,
      CSSStyleSheet: class {},
      closed: false,
      focus: vi.fn(),
      print: vi.fn(),
      close: vi.fn(),
    }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    vi.mocked(createDynamicReportStyleSheets).mockResolvedValueOnce({
      styleSheets: [],
      failedCount: 1,
    })
    await expect(
      printDynamicReport(
        '<link rel="stylesheet" href="css/report.css"><p>report</p>',
        'Report',
      ),
    ).resolves.toEqual({ isStyleMissing: true })
    expect(tab.print).toHaveBeenCalledOnce()
    expect(tab.close).not.toHaveBeenCalled()
  })

  it('does not print when the user closes the tab during style loading', async () => {
    const tab = {
      CSSStyleSheet: class {},
      closed: true,
      print: vi.fn(),
      close: vi.fn(),
    }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    await expect(printDynamicReport('<p>report</p>', 'Report')).rejects.toThrow(
      'was closed',
    )
    expect(tab.print).not.toHaveBeenCalled()
  })

  it('waits for screenshot decoding and reports broken images without printing', async () => {
    const target = document.implementation.createHTMLDocument()
    const decode = vi.fn().mockRejectedValue(new Error('Image failed'))
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true,
      value: decode,
    })
    const tab = {
      document: target,
      CSSStyleSheet: class {
        replaceSync = vi.fn()
      },
      closed: false,
      print: vi.fn(),
      close: vi.fn(),
    }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    await expect(
      printDynamicReport(
        '<meta name="fews-dynamic-report-styling" content="isolated"><img src="data:image/png;base64,test"><p>Source data and valid time</p>',
        'Report',
      ),
    ).rejects.toThrow('Image failed')
    expect(decode).toHaveBeenCalledOnce()
    expect(target.body.textContent).toBe('Source data and valid time')
    expect(tab.print).not.toHaveBeenCalled()
    expect(tab.close).toHaveBeenCalledOnce()
  })
})
