// The styles of a report are in a `@scope`. A selector there starts inside the
// report, unless it has ":scope" or "&", which are the element with the report.
const SCOPE = /:scope(?![\w-])|&/
// Not part of the report as it is shown in the Web OC
const PAGE_ELEMENT = /^(?:html|body)(?![\w-])/
const PAGE_PSEUDO_CLASS = /:(?:root|host)(?![\w-])/

/**
 * Whether a selector is for the dark theme: it has the class `dark` on the
 * element around the report, like ".dark :scope" and "p:is(.dark *)". It does
 * not match in ".dark p", which is for a class of the report itself.
 */
export function isDarkThemeSelector(selectorList: string): boolean {
  return split(selectorList, ',').some((selector) => {
    const compounds = getCompounds(selector)
    return (
      (hasDarkAncestor(compounds) && SCOPE.test(compounds[1])) ||
      compounds
        .flatMap(getAlternatives)
        .some((list) =>
          split(list, ',').some((item) => hasDarkAncestor(getCompounds(item))),
        )
    )
  })
}

/** Whether a selector can match in the report, and not only in a whole page */
export function canMatchInReport(selectorList: string): boolean {
  return split(selectorList, ',').some((selector) => {
    if (isDarkThemeSelector(selector)) return true
    const compounds = getCompounds(selector)
    return !hasDarkAncestor(compounds) && !compounds.some(isPage)
  })
}

function isPage(compound: string): boolean {
  // Not in brackets, such as ":not(:root)"
  const [name] = compound.split('(')
  return PAGE_ELEMENT.test(name) || PAGE_PSEUDO_CLASS.test(name)
}

/** The elements of a selector, without the ">" between them */
function getCompounds(selector: string): string[] {
  return split(selector.trim(), ' ').filter((part) => part !== '>')
}

function hasDarkAncestor([first, next]: string[]): boolean {
  return next !== undefined && !/^[+~]$/.test(next) && isDarkClass(first)
}

/** ".dark", also as ":is(.dark)" or with a pseudo-class */
function isDarkClass(compound: string): boolean {
  return (
    split(compound, ':')[0] === '.dark' ||
    getAlternatives(compound).some((list) =>
      split(list, ',').some((selector) => isDarkClass(selector.trim())),
    )
  )
}

/** The selectors in ":is(...)" and ":where(...)" */
function getAlternatives(compound: string): string[] {
  return split(compound, ':')
    .filter((part) => /^(?:is|where)\(/.test(part))
    .map((part) => part.slice(part.indexOf('(') + 1, -1))
}

/** Split at a separator that is not inside brackets */
function split(text: string, separator: string): string[] {
  const parts = ['']
  let depth = 0
  for (const character of text) {
    if ('(['.includes(character)) depth++
    if (')]'.includes(character)) depth--
    if (depth === 0 && character === separator) parts.push('')
    else parts[parts.length - 1] += character
  }
  return parts.filter((part) => part !== '')
}
