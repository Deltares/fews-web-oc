import { sanitizeDynamicReport } from './sanitize'
import {
  createDynamicReportStyleSheets,
  resolveCssUrls,
  setColorScheme,
} from './styles'
import { getResourcesStaticUrl } from '@/lib/fews-config'

export interface PrintResult {
  /** Not all style sheets of the report could be loaded */
  isStyleMissing: boolean
}

/**
 * Print the report in a new tab. A report without one of its style sheets is
 * printed as well, the result says so.
 */
export async function printDynamicReport(
  html: string,
  title: string,
): Promise<PrintResult> {
  const tab = window.open('about:blank', '_blank')
  if (!tab) throw new Error('The browser blocked the report print tab')
  tab.opener = null
  try {
    if (!hasStyleSheetConstructor(tab)) {
      throw new Error('The browser does not support report print styles')
    }
    if (tab.closed) throw new Error('The report print tab was closed')
    const report = sanitizeDynamicReport(html, { includePrintStyles: true })
    if (!report) throw new Error('The report has no content')
    // Construct sheets in the print document, retaining each resource's URL base.
    const { styleSheets, failedCount } = await createDynamicReportStyleSheets(
      report.styles,
      tab.CSSStyleSheet,
      false,
    )
    // A print is on white paper
    setColorScheme(styleSheets, 'light')
    const target = tab.document
    target.title =
      new DOMParser().parseFromString(html, 'text/html').title || title
    const base = target.createElement('base')
    base.href = new URL(getResourcesStaticUrl(''), window.location.href).href
    target.head.appendChild(base)
    const container = target.createElement('div')
    container.className = 'dynamic-report'
    container.appendChild(target.importNode(report.fragment, true))
    target.body.replaceChildren(container)
    const defaults: CSSStyleSheet[] = []
    if (report.styling === 'weboc') {
      for (const sheet of [
        ...document.styleSheets,
        ...document.adoptedStyleSheets,
      ]) {
        const style = new tab.CSSStyleSheet({
          baseURL: sheet.href ?? document.baseURI,
        })
        style.replaceSync(
          resolveCssUrls(
            Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n'),
            sheet.href ?? document.baseURI,
          ),
        )
        defaults.push(style)
      }
    }
    target.adoptedStyleSheets = [...defaults, ...styleSheets]
    container.getBoundingClientRect()
    if (report.styling === 'weboc') {
      const reportFontElement =
        container.querySelector('.report-body, .report-header') ??
        container.firstElementChild ??
        container
      const fontStyle = target.createElement('span').style
      fontStyle.fontFamily = tab.getComputedStyle(reportFontElement).fontFamily
      const fontFamily = fontStyle.fontFamily || 'sans-serif'
      const printSheet = new tab.CSSStyleSheet()
      printSheet.replaceSync(createPrintCss(target.title, fontFamily))
      target.adoptedStyleSheets = [printSheet, ...target.adoptedStyleSheets]
    }
    await Promise.all(Array.from(target.images, (image) => image.decode()))
    await target.fonts.ready
    if (tab.closed) throw new Error('The report print tab was closed')
    tab.focus()
    tab.print()
    return { isStyleMissing: failedCount > 0 }
  } catch (error) {
    tab.close()
    throw error
  }
}

export function createPrintCss(
  title: string,
  fontFamily = 'sans-serif',
): string {
  return `
html, body {
  display: block !important;
  position: static !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  overflow: visible !important;
}
@media print {
  @page {
    margin: 20mm 0;
    @top-center {
      content: ${JSON.stringify(title.replace(/\s+/g, ' ').trim())};
      font-family: ${fontFamily};
      font-size: 10pt;
    }
    @bottom-center {
      content: "Page " counter(page) " out of " counter(pages);
      font-family: ${fontFamily};
      font-size: 10pt;
    }
  }
  @page :first {
    margin-top: 0;
    @top-center {
      content: none;
    }
  }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
  }
  .dynamic-report,
  .dynamic-report :is(div, section, article, main, header, footer) {
    display: block !important;
    position: static !important;
    height: auto !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow: visible !important;
    contain: none !important;
  }
  .dynamic-report * {
    overflow: visible !important;
    max-height: none !important;
  }
  .dynamic-report img, .dynamic-report tr {
    break-inside: avoid;
  }
}`
}

function hasStyleSheetConstructor(
  tab: Window,
): tab is Window & Pick<typeof globalThis, 'CSSStyleSheet'> {
  return 'CSSStyleSheet' in tab && typeof tab.CSSStyleSheet === 'function'
}
