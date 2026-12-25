const documentSheets = new WeakMap<Document, Map<string, CSSStyleSheet>>()

/**
 * Sets the CSS with this id in the document, or removes it without CSS.
 *
 * Uses a constructed style sheet: a strict `style-src` Content Security Policy
 * blocks `<style>` elements, but not these. They come after all style sheets
 * in the `<head>`.
 */
export function setDocumentStyles(
  id: string,
  css: string | undefined,
  doc: Document = document,
): void {
  if (!('adoptedStyleSheets' in doc)) {
    setStyleElement(id, css, doc)
    return
  }
  const sheets = documentSheets.get(doc) ?? new Map<string, CSSStyleSheet>()
  documentSheets.set(doc, sheets)
  let sheet = sheets.get(id)
  if (!css) {
    if (!sheet) return
    sheets.delete(id)
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet)
    return
  }
  if (!sheet) {
    sheet = new (doc.defaultView ?? globalThis).CSSStyleSheet()
    sheets.set(id, sheet)
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
  }
  sheet.replaceSync(css)
}

/** For environments without adopted style sheets, like jsdom */
function setStyleElement(
  id: string,
  css: string | undefined,
  doc: Document,
): void {
  let element = doc.getElementById(id)
  if (!css) {
    element?.remove()
    return
  }
  if (!element) {
    element = doc.createElement('style')
    element.id = id
    doc.head.appendChild(element)
  }
  element.textContent = css
}
