// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vite-plus/test'
import {
  createDynamicReportStyleSheets,
  hasDarkRules,
  resolveCssUrls,
  setColorScheme,
} from '@/lib/dynamic-report/styles'

vi.mock('@/lib/fews-config', () => ({
  getResourcesStaticUrl: (path = '') =>
    `https://fews.example/resources/${path}`,
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => (request: Request) => request,
}))

describe('createDynamicReportStyleSheets', () => {
  it('loads inline and linked CSS in order and retains each URL base', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response('.linked { background: url(legend.png) }'),
      )
    const parsed: string[] = []
    class StyleSheet {
      cssRules: { cssText: string }[] = []
      replaceSync(css: string) {
        parsed.push(css)
        this.cssRules = [{ cssText: css }]
      }
    }
    try {
      await createDynamicReportStyleSheets(
        [
          { type: 'inline', css: '#title { color: red }' },
          { type: 'resource', resource: 'css/report.css' },
        ],
        StyleSheet as typeof CSSStyleSheet,
        false,
      )
      expect(fetch).toHaveBeenCalledOnce()
      expect(parsed[0]).toContain('color: red')
      expect(parsed.at(-1)).toContain(
        'url("https://fews.example/resources/css/legend.png")',
      )
    } finally {
      fetch.mockRestore()
    }
  })
})

describe('resolveCssUrls', () => {
  it('skips escaped strings, comments and non-URL identifiers', () => {
    const css = `p {content: "escaped \\" url(foo)"; --text: 'url(bar)'; background: myurl(foo)} /* url(comment) */`
    expect(resolveCssUrls(css, 'https://fews.example/')).toBe(css)
  })

  it('supports uppercase URLs, whitespace and escaped unquoted paths', () => {
    expect(
      resolveCssUrls(
        'p {background: URL(  map\\(1\\).png  )}',
        'https://fews.example/resources/',
      ),
    ).toBe('p {background: url("https://fews.example/resources/map(1).png")}')
  })

  it('preserves unterminated tokens without repeatedly scanning their contents', () => {
    const css = 'p {background: url(' + 'url('.repeat(25000)
    expect(resolveCssUrls(css, 'https://fews.example/')).toBe(css)
    expect(resolveCssUrls('/* url(foo)', 'https://fews.example/')).toBe(
      '/* url(foo)',
    )
    expect(resolveCssUrls('"url(foo)', 'https://fews.example/')).toBe(
      '"url(foo)',
    )
  })

  it('preserves relative stylesheet assets when CSS is serialized into another document', () => {
    expect(
      resolveCssUrls(
        'p {background: url("../legend.png")} @font-face {src: url(font.woff2)}',
        'https://fews.example/resources/css/report.css',
      ),
    ).toBe(
      'p {background: url("https://fews.example/resources/legend.png")} @font-face {src: url("https://fews.example/resources/css/font.woff2")}',
    )
  })

  it('leaves text, comments and data URLs unchanged', () => {
    const css =
      'p {content: "url(foo)"; background: url("data:image/png;base64,abc")} /* url(foo) */'
    expect(resolveCssUrls(css, 'https://fews.example/')).toBe(css)
  })

  it('resolves quoted paths with parentheses and CSS escapes', () => {
    expect(
      resolveCssUrls(
        'p {background: url("map (1)\\20 legend.png")}',
        'https://fews.example/resources/',
      ),
    ).toBe(
      'p {background: url("https://fews.example/resources/map%20(1)%20legend.png")}',
    )
  })
})

describe('hasDarkRules', () => {
  function sheet(...rules: object[]): CSSStyleSheet {
    return { cssRules: rules } as unknown as CSSStyleSheet
  }

  it.each([
    '.dark :scope',
    '.dark .dynamic-report:scope',
    'p, .dark :scope td',
    '.dark &',
    ':is(.dark) :scope',
    ':scope:where(.dark *)',
    '.dark > :scope',
    '.dark:not(.print) :scope td',
    'td:is(p, .dark td)',
  ])('finds %s, also in a nested rule', (selectorText) => {
    expect(hasDarkRules([sheet({ selectorText })])).toBe(true)
    expect(hasDarkRules([sheet({ cssRules: [{ selectorText }] })])).toBe(true)
  })

  it.each([
    ':scope',
    '.dark',
    '.legend.dark td',
    'td.dark',
    '.legend .dark, .legend td',
    '.legend .dark span',
    ':scope .dark span',
    '.legend > .dark span',
    '.legend :is(.dark) span',
    '.dark + :scope',
    '.dark td',
    '.dark .dynamic-report',
    '.dark .page :scope',
    ':scope:not(.dark *)',
    'td:has(.dark span)',
    '.dark-blue td',
  ])('ignores %s', (selectorText) => {
    expect(hasDarkRules([sheet({ selectorText })])).toBe(false)
  })
})

describe('a report with rules for the colour scheme of the browser', () => {
  const mediaRule = (mediaText: string) => ({
    media: { mediaText },
    cssRules: [],
  })
  const sheetOf = (...cssRules: object[]) =>
    ({ cssRules }) as unknown as CSSStyleSheet

  it('has dark rules only with a query for dark', () => {
    const hasRules = (query: string) =>
      hasDarkRules([
        sheetOf({
          cssRules: [
            { ...mediaRule(query), cssRules: [{ selectorText: 'p' }] },
          ],
        }),
      ])
    expect(hasRules('(prefers-color-scheme: dark)')).toBe(true)
    expect(hasRules('screen and (prefers-color-scheme:dark)')).toBe(true)
    expect(hasRules('(prefers-color-scheme: light)')).toBe(false)
    expect(hasRules('(min-width: 600px)')).toBe(false)
  })

  it.each([
    ['p', true],
    [':scope', true],
    ['body, :scope', true],
    [':root', false],
    ['html, body p', false],
    [':host', false],
    ['.dark td', false],
  ])('has dark rules with "%s" in the query: %s', (selectorText, expected) => {
    const media = mediaRule('(prefers-color-scheme: dark)')
    const cssRules = [{ selectorText }]
    expect(hasDarkRules([sheetOf({ ...media, cssRules })])).toBe(expected)
  })

  it('has no dark rules with a query without a selector', () => {
    const query = mediaRule('(prefers-color-scheme: dark)')
    expect(hasDarkRules([sheetOf(query)])).toBe(false)
    // A query inside a rule sets the colours of that rule
    const nested = (selectorText: string) =>
      hasDarkRules([sheetOf({ selectorText, cssRules: [query] })])
    expect(nested('p')).toBe(true)
    expect(nested(':root')).toBe(false)
  })

  it('follows the background of the report instead of the browser', () => {
    const dark = mediaRule('screen and (prefers-color-scheme: dark)')
    const light = mediaRule('(prefers-color-scheme: light)')
    const width = mediaRule('(min-width: 600px)')
    const sheets = [sheetOf({ cssRules: [dark, light, width] })]
    const texts = () => [dark, light, width].map((rule) => rule.media.mediaText)

    const onPaper = [
      'screen and (max-width: 0px)',
      '(min-width: 0px)',
      '(min-width: 600px)',
    ]
    setColorScheme(sheets, 'light')
    expect(texts()).toEqual(onPaper)
    setColorScheme(sheets, 'dark')
    expect(texts()).toEqual([
      'screen and (min-width: 0px)',
      '(max-width: 0px)',
      '(min-width: 600px)',
    ])
    setColorScheme(sheets, 'light')
    expect(texts()).toEqual(onPaper)
  })
})

it('counts the style sheets that could not be loaded', async () => {
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('', { status: 404 }))
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await expect(
      createDynamicReportStyleSheets([
        { type: 'resource', resource: 'css/missing.css' },
      ]),
    ).resolves.toEqual({ styleSheets: [], failedCount: 1 })
  } finally {
    fetch.mockRestore()
    error.mockRestore()
  }
})
