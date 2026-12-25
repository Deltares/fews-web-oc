import { getResourcesStaticUrl } from '@/lib/fews-config'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { canMatchInReport, isDarkThemeSelector } from './darkThemeSelector'
import { type DynamicReportStyle, scopeCss } from './sanitize'

export interface DynamicReportStyleSheets {
  styleSheets: CSSStyleSheet[]
  /** Number of style sheets that could not be loaded */
  failedCount: number
}

/**
 * Create constructable style sheets for reports. They are scoped by default;
 * print documents can opt out because they contain only the report. Style
 * sheets from FEWS static resources are fetched with authentication headers
 * and use their own URL as the base for relative url()s.
 */
export async function createDynamicReportStyleSheets(
  styles: DynamicReportStyle[],
  StyleSheet: typeof CSSStyleSheet = CSSStyleSheet,
  scoped = true,
): Promise<DynamicReportStyleSheets> {
  const loaded = (await Promise.all(styles.map(loadStyle))).filter(
    (style) => style !== undefined,
  )
  return {
    styleSheets: loaded.map((style) =>
      createScopedStyleSheet(style.css, StyleSheet, style.baseURL, scoped),
    ),
    failedCount: styles.length - loaded.length,
  }
}

const COLOR_SCHEME_QUERY = /\(\s*prefers-color-scheme\s*:\s*(light|dark)\s*\)/gi

/**
 * Whether the report has its own colours for the dark theme: rules for a
 * report inside an element with the class `dark`, see the documentation of
 * the dynamic report styling, or for a browser with the dark colour scheme.
 * Only rules that can match: a report without paper has to be readable.
 */
export function hasDarkRules(styleSheets: CSSStyleSheet[]): boolean {
  return styleSheets.some((sheet) =>
    Array.from(sheet.cssRules ?? []).some((rule) => isDarkRule(rule)),
  )
}

/** @param isInQuery Whether the rule is in a media query for dark */
function isDarkRule(rule: CSSRule, isInQuery = false): boolean {
  const nested = getNestedRules(rule)
  if (!('selectorText' in rule) || typeof rule.selectorText !== 'string') {
    const isDark = isInQuery || isDarkMediaRule(rule)
    return nested.some((child) => isDarkRule(child, isDark))
  }
  if (!canMatchInReport(rule.selectorText)) return false
  return (
    isInQuery ||
    isDarkThemeSelector(rule.selectorText) ||
    // A query in a rule can have declarations without a selector
    nested.some((child) => isDarkMediaRule(child) || isDarkRule(child))
  )
}

function isDarkMediaRule(rule: CSSRule): boolean {
  const queries = getMedia(rule)?.mediaText.matchAll(COLOR_SCHEME_QUERY) ?? []
  return [...queries].some(([, scheme]) => scheme.toLowerCase() === 'dark')
}

function getNestedRules(rule: CSSRule): CSSRule[] {
  return 'cssRules' in rule ? Array.from(rule.cssRules as CSSRuleList) : []
}

function getMedia(rule: CSSRule): MediaList | undefined {
  return 'media' in rule ? (rule.media as MediaList) : undefined
}

// The queries for a colour scheme as written in the report
const originalMedia = new WeakMap<CSSRule, string>()

/**
 * Let the rules in `@media (prefers-color-scheme: ...)` follow the background
 * that the report is shown on, instead of the setting of the browser.
 */
export function setColorScheme(
  styleSheets: CSSStyleSheet[],
  scheme: 'light' | 'dark',
): void {
  styleSheets.forEach((sheet) =>
    Array.from(sheet.cssRules ?? []).forEach((rule) =>
      setRuleColorScheme(rule, scheme),
    ),
  )
}

function setRuleColorScheme(rule: CSSRule, scheme: 'light' | 'dark'): void {
  const media = getMedia(rule)
  if (media) {
    const original = originalMedia.get(rule) ?? media.mediaText
    originalMedia.set(rule, original)
    // Conditions that are always true or false, also in a longer query
    const mediaText = original.replace(
      COLOR_SCHEME_QUERY,
      (_, wanted: string) =>
        wanted.toLowerCase() === scheme
          ? '(min-width: 0px)'
          : '(max-width: 0px)',
    )
    if (mediaText !== media.mediaText) media.mediaText = mediaText
  }
  getNestedRules(rule).forEach((nested) => setRuleColorScheme(nested, scheme))
}

async function loadStyle(
  style: DynamicReportStyle,
): Promise<{ css: string; baseURL: string } | undefined> {
  if (style.type === 'inline') {
    return { css: style.css, baseURL: getResourcesStaticUrl('') }
  }

  const url = getResourcesStaticUrl(style.resource)
  try {
    const transformRequest = createTransformRequestFn()
    const response = await fetch(await transformRequest(new Request(url)))
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`)
    }
    return { css: await response.text(), baseURL: url }
  } catch (error) {
    console.error(`Failed to load dynamic report style sheet: ${url}`, error)
    return undefined
  }
}

/**
 * Scope the CSS to the report container. The CSS is parsed on its own first
 * and only the complete rules are scoped, so an unbalanced "}" cannot close
 * the scope and style the rest of the WebOC.
 */
function createScopedStyleSheet(
  css: string,
  StyleSheet: typeof CSSStyleSheet,
  baseURL?: string,
  scoped = true,
): CSSStyleSheet {
  const parsed = new StyleSheet({ baseURL })
  parsed.replaceSync(css)
  const rules = resolveCssUrls(
    Array.from(parsed.cssRules, (rule) => rule.cssText).join('\n'),
    baseURL ?? document.baseURI,
  )
  const sheet = new StyleSheet({ baseURL })
  sheet.replaceSync(scoped ? scopeCss(rules) : rules)
  return sheet
}

/**
 * Serializing CSS rules loses their URL base in browsers that ignore the
 * constructable sheet baseURL option. Leave strings and comments untouched.
 */
export function resolveCssUrls(css: string, baseURL: string): string {
  const base = new URL(baseURL, document.baseURI)
  const chunks: string[] = []
  let start = 0
  let index = 0
  while (index < css.length) {
    const end = cssTokenEnd(css, index)
    if (end !== index) {
      index = end
      continue
    }
    const url = readCssUrl(css, index)
    if (url) {
      if (url.value !== undefined) {
        chunks.push(
          css.slice(start, index),
          `url(${JSON.stringify(new URL(decodeCssUrl(url.value), base).href)})`,
        )
        start = url.end
      }
      index = url.end
    } else {
      index++
    }
  }
  chunks.push(css.slice(start))
  return chunks.join('')
}

function cssTokenEnd(css: string, index: number): number {
  if (css.startsWith('/*', index)) {
    const end = css.indexOf('*/', index + 2)
    return end < 0 ? css.length : end + 2
  }
  if (css[index] === '"' || css[index] === "'") {
    return cssStringEnd(css, index)
  }
  return index
}

function cssStringEnd(css: string, start: number): number {
  let index = start + 1
  while (index < css.length) {
    if (css[index] === css[start]) return index + 1
    index += css[index] === '\\' ? 2 : 1
  }
  return css.length
}

function readCssUrl(
  css: string,
  start: number,
): { value?: string; end: number } | undefined {
  if (css.slice(start, start + 4).toLowerCase() !== 'url(') return undefined
  if (start > 0 && /[\w-]/.test(css[start - 1])) return undefined
  let index = skipCssWhitespace(css, start + 4)
  const quoted = css[index] === '"' || css[index] === "'"
  const valueStart = quoted ? index + 1 : index
  index = quoted ? cssStringEnd(css, index) : cssUnquotedUrlEnd(css, index)
  const value = css.slice(valueStart, quoted ? index - 1 : index)
  index = skipCssWhitespace(css, index)
  return css[index] === ')' ? { value, end: index + 1 } : { end: index }
}

function skipCssWhitespace(css: string, start: number): number {
  let index = start
  while (/\s/.test(css[index] ?? '') && index < css.length) index++
  return index
}

function cssUnquotedUrlEnd(css: string, start: number): number {
  let index = start
  while (index < css.length && css[index] !== ')' && !/\s/.test(css[index])) {
    index += css[index] === '\\' ? 2 : 1
  }
  return index
}

function decodeCssUrl(value: string): string {
  return value.replace(/\\([0-9a-f]{1,6}\s?|[\s\S])/gi, (_, escaped: string) =>
    /^[0-9a-f]/i.test(escaped)
      ? String.fromCodePoint(Number.parseInt(escaped.trim(), 16) || 0xfffd)
      : escaped,
  )
}
