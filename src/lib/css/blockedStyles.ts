/*
 * A Content Security Policy without 'unsafe-inline' in `style-src` blocks the
 * `style` attributes and `<style>` elements in HTML and SVG that the WebOC
 * shows, like reports. In Chromium also in documents that are not shown, such
 * as those of DOMParser: the attribute is there, but `element.style` is empty.
 *
 * The policy does not block styles that a script sets, so the functions here
 * set the blocked styles again. They do nothing when the styles were allowed.
 */

/** Applies the blocked `style` attributes of the node and its descendants */
export function restoreStyleAttributes(root: Node): void {
  if (isStyled(root)) restoreStyleAttribute(root)
  if (!('querySelectorAll' in root)) return
  for (const element of (root as ParentNode).querySelectorAll('[style]')) {
    if (isStyled(element)) restoreStyleAttribute(element)
  }
}

/**
 * Applies the blocked `style` attributes and `<style>` elements in a document,
 * or in a part of it. Returns a function that removes the style sheets.
 */
export function restoreBlockedStyles(root: Document | Element): () => void {
  restoreStyleAttributes(root)
  const doc = root.ownerDocument ?? (root as Document)
  const view = doc.defaultView
  if (!view || !('adoptedStyleSheets' in doc)) return () => {}

  // A blocked <style> has no sheet
  const sheets = Array.from(root.querySelectorAll('style'))
    .filter(
      (style) =>
        !style.sheet &&
        style.textContent?.trim() &&
        // Other types, such as templates, have no sheet either
        /^(text\/css)?$/i.test(style.type),
    )
    .map((style) => {
      const sheet = new view.CSSStyleSheet({ media: style.media })
      sheet.replaceSync(style.textContent ?? '')
      return sheet
    })
  if (sheets.length === 0) return () => {}
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, ...sheets]
  return () => {
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(
      (sheet) => !sheets.includes(sheet),
    )
  }
}

/**
 * For the `load` event of an `<iframe>`. A `blob:` document has the policy of
 * the WebOC. Leaves documents of another origin as they are.
 */
export function restoreFrameStyles(event: Event): void {
  const frame = event.target as HTMLIFrameElement
  if (frame.contentDocument) restoreBlockedStyles(frame.contentDocument)
}

type StyledElement = Element & ElementCSSInlineStyle

// Not instanceof: the element can be of another window, like a frame
function isStyled(node: Node): node is StyledElement {
  return 'style' in node && 'getAttribute' in node
}

function restoreStyleAttribute(element: StyledElement): void {
  const css = element.getAttribute('style')
  if (css?.trim() && element.style.length === 0) element.style.cssText = css
}
