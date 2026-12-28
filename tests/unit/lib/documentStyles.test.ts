// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { setDocumentStyles } from '@/lib/css/documentStyles'

// jsdom has no adoptedStyleSheets
function documentWithAdoptedSheets() {
  const doc = document.implementation.createHTMLDocument()
  doc.adoptedStyleSheets = []
  return doc
}

afterEach(() => document.head.replaceChildren())

describe('setDocumentStyles', () => {
  it('adds, changes and removes a constructed style sheet', () => {
    const doc = documentWithAdoptedSheets()
    setDocumentStyles('a', 'p { color: red }', doc)
    setDocumentStyles('b', 'b { color: red }', doc)
    const [first, second] = doc.adoptedStyleSheets
    expect(doc.querySelector('style')).toBeNull()

    setDocumentStyles('a', 'i { color: red }', doc)
    expect(doc.adoptedStyleSheets).toEqual([first, second])
    expect(first.cssRules[0].cssText).toContain('i {')

    setDocumentStyles('a', undefined, doc)
    setDocumentStyles('a', undefined, doc)
    expect(doc.adoptedStyleSheets).toEqual([second])
  })

  it('uses a style element where these are not supported', () => {
    setDocumentStyles('a', 'p { color: red }')
    setDocumentStyles('a', 'i { color: red }')
    expect(document.head.querySelectorAll('#a')).toHaveLength(1)
    expect(document.getElementById('a')?.textContent).toBe('i { color: red }')
    setDocumentStyles('a', '')
    expect(document.getElementById('a')).toBeNull()
  })
})
