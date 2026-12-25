/**
 * Whether a selector is for the dark theme: it has the class `dark` on an
 * element around the report, like ".dark :scope" and ":scope:where(.dark *)".
 * That is the first element of a selector. After another one, like in
 * ".legend .dark td", it is a class of the report itself.
 */
export function isDarkThemeSelector(selectorList: string): boolean {
  return split(selectorList, ',').some((selector) => {
    // The combinators ">", "+" and "~" have spaces around them in a CSS rule
    const [first, next, ...rest] = split(selector.trim(), ' ')
    const isAncestor = next !== undefined && next !== '+' && next !== '~'
    if (isAncestor && isDarkClass(first)) return true
    return [first, next ?? '', ...rest]
      .flatMap(getAlternatives)
      .some(isDarkThemeSelector)
  })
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
