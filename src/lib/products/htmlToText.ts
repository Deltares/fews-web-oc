import { isLayoutTable, tableToText } from './tableToText'
import { TextBlock } from './textBlock'

const LINE_WIDTH = 130
// Deeper elements are read as text only, which limits the recursion
const MAX_DEPTH = 100
const SKIPPED_ELEMENTS = new Set([
  'iframe',
  'img',
  'script',
  'style',
  'template',
  'title',
])
const ROMAN_NUMERALS: [number, string][] = [
  [1000, 'm'],
  [900, 'cm'],
  [500, 'd'],
  [400, 'cd'],
  [100, 'c'],
  [90, 'xc'],
  [50, 'l'],
  [40, 'xl'],
  [10, 'x'],
  [9, 'ix'],
  [5, 'v'],
  [4, 'iv'],
  [1, 'i'],
]

interface Writer {
  /** The block that the text goes to */
  block: TextBlock
  /** Set in headings */
  isUppercase: boolean
  wordCount: number
  depth: number
}

type ElementWriter = (writer: Writer, element: Element) => void

const ELEMENT_WRITERS = new Map<string, ElementWriter>([
  ['a', writeLink],
  ['article', blockWriter(1)],
  ['aside', blockWriter(1)],
  ['blockquote', writeQuote],
  ['br', (writer) => writer.block.addLineBreak()],
  ['caption', writeCell],
  ['div', blockWriter(1)],
  ['footer', blockWriter(1)],
  ['form', blockWriter(1)],
  ['h1', headingWriter(3)],
  ['h2', headingWriter(3)],
  ['h3', headingWriter(3)],
  ['h4', headingWriter(2)],
  ['h5', headingWriter(2)],
  ['h6', headingWriter(2)],
  ['header', blockWriter(1)],
  ['hr', writeRule],
  ['main', blockWriter(1)],
  ['nav', blockWriter(1)],
  ['ol', writeOrderedList],
  ['p', blockWriter(2)],
  ['pre', writePre],
  ['section', blockWriter(1)],
  ['table', writeTable],
  ['td', writeCell],
  ['th', writeCell],
  ['ul', (writer, element) => writeList(writer, element, () => ' * ')],
])

/**
 * The plain text of HTML, for an email or a log message: lines wrap at 130
 * characters, headings are upper case, a link is followed by its address,
 * tables of data are in columns, and images and iframes are left out.
 *
 * The HTML is parsed to a document that is not part of the page, so that no
 * script runs and nothing is loaded.
 */
export function htmlToText(html: string) {
  const { body } = new DOMParser().parseFromString(html, 'text/html')
  const writer: Writer = {
    block: new TextBlock({ width: LINE_WIDTH }),
    isUppercase: false,
    wordCount: 0,
    depth: 0,
  }
  writeChildren(writer, body)
  return writer.block.toString()
}

function writeText(writer: Writer, text: string) {
  writer.block.addText(text, (word) => {
    writer.wordCount++
    return writer.isUppercase ? word.toUpperCase() : word
  })
}

function writeNode(writer: Writer, node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    writeText(writer, node.textContent ?? '')
  } else if (node.nodeType === Node.ELEMENT_NODE) {
    const element = node as Element
    if (SKIPPED_ELEMENTS.has(element.localName)) return
    const write = ELEMENT_WRITERS.get(element.localName) ?? writeChildren
    write(writer, element)
  }
}

function writeChildren(writer: Writer, element: Element) {
  if (writer.depth >= MAX_DEPTH) {
    writeDeepText(writer, element)
    return
  }
  writer.depth++
  for (let node = element.firstChild; node; node = node.nextSibling) {
    writeNode(writer, node)
  }
  writer.depth--
}

/** The text of an element, without recursion */
function writeDeepText(writer: Writer, element: Element) {
  const walker = element.ownerDocument.createTreeWalker(
    element,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) => {
      if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT
      return SKIPPED_ELEMENTS.has((node as Element).localName)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_SKIP
    },
  )
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    writeText(writer, node.textContent ?? '')
  }
}

/** Writes to another block, which is returned */
function writeInto(writer: Writer, block: TextBlock, write: () => void) {
  const parent = writer.block
  writer.block = block
  write()
  writer.block = parent
  return block
}

function writeBlock(
  writer: Writer,
  element: Element,
  block: TextBlock,
  trailingLineBreaks: number,
) {
  writeInto(writer, block, () => writeChildren(writer, element))
  writer.block.addBlock(
    block.toString(),
    block.leadingLineBreaks,
    Math.max(block.pendingLineBreaks, trailingLineBreaks),
  )
}

/** A block with the same number of line breaks before and after it */
function blockWriter(lineBreaks: number): ElementWriter {
  return (writer, element) => {
    const block = writer.block.child({ leadingLineBreaks: lineBreaks })
    writeBlock(writer, element, block, lineBreaks)
  }
}

function headingWriter(leadingLineBreaks: number): ElementWriter {
  return (writer, element) => {
    const { isUppercase } = writer
    writer.isUppercase = true
    writeBlock(writer, element, writer.block.child({ leadingLineBreaks }), 2)
    writer.isUppercase = isUppercase
  }
}

function writePre(writer: Writer, element: Element) {
  const block = writer.block.child({ leadingLineBreaks: 2, isPre: true })
  writeBlock(writer, element, block, 2)
}

function writeRule(writer: Writer) {
  const block = writer.block.child({ leadingLineBreaks: 2 })
  writeInto(writer, block, () => writeText(writer, '-'.repeat(LINE_WIDTH)))
  writer.block.addBlock(block.toString(), 2, 2)
}

function trimNewlines(text: string) {
  let start = 0
  let end = text.length
  while (text[start] === '\n') start++
  while (end > start && text[end - 1] === '\n') end--
  return text.slice(start, end)
}

function writeQuote(writer: Writer, element: Element) {
  const block = writer.block.child({ reservedWidth: 2, leadingLineBreaks: 2 })
  writeInto(writer, block, () => writeChildren(writer, element))
  const quoted = trimNewlines(block.toString())
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n')
  writer.block.addBlock(
    quoted,
    block.leadingLineBreaks,
    Math.max(block.pendingLineBreaks, 2),
  )
}

function writeLink(writer: Writer, link: Element) {
  const href = (link.getAttribute('href') ?? '').replace(/^mailto:/, '')
  const { wordCount } = writer
  writeChildren(writer, link)
  if (!href || href.startsWith('#')) return

  // Preformatted text is not split into words
  const hasText =
    writer.wordCount > wordCount ||
    (writer.block.isPre && link.textContent?.trim() !== '')
  writer.block.addText(hasText ? ` [${href}]` : href)
}

function toRoman(value: number) {
  let rest = value
  let roman = ''
  for (const [size, numeral] of ROMAN_NUMERALS) {
    while (rest >= size) {
      roman += numeral
      rest -= size
    }
  }
  return roman
}

function toLetters(value: number) {
  let rest = value
  let letters = ''
  while (rest > 0) {
    rest--
    letters = String.fromCodePoint(97 + (rest % 26)) + letters
    rest = Math.floor(rest / 26)
  }
  return letters
}

/** The number of a list item, in the style of the `type` of the list */
function formatNumber(value: number, type: string) {
  const style = type.toLowerCase()
  const hasNumeral = value > 0 && value < 4000
  if (!hasNumeral || (style !== 'a' && style !== 'i')) return String(value)

  const numeral = style === 'a' ? toLetters(value) : toRoman(value)
  return type === style ? numeral : numeral.toUpperCase()
}

function writeOrderedList(writer: Writer, list: Element) {
  const start = Number.parseInt(list.getAttribute('start') ?? '', 10)
  const type = list.getAttribute('type') ?? '1'
  let value = Number.isNaN(start) ? 1 : start
  writeList(writer, list, () => ` ${formatNumber(value++, type)}. `)
}

function isListContent(node: Node) {
  if (node.nodeType === Node.ELEMENT_NODE) return true
  return node.nodeType === Node.TEXT_NODE && node.textContent?.trim() !== ''
}

function writeList(writer: Writer, list: Element, nextMarker: () => string) {
  const isNested = list.parentElement?.localName === 'li'
  const items = Array.from(list.childNodes).filter(isListContent)
  if (items.length === 0) return

  const markers = items.map((item) => {
    if ((item as Element).localName !== 'li') return ''
    return isNested ? nextMarker().trimStart() : nextMarker()
  })
  const indent = markers.reduce(
    (max, marker) => Math.max(max, marker.length),
    0,
  )
  const listBlock = writer.block.child({ leadingLineBreaks: isNested ? 1 : 2 })
  for (const [index, item] of items.entries()) {
    writeListItem(writer, listBlock, item, markers[index].padEnd(indent))
  }

  const text = listBlock.toString()
  if (!text) return
  writer.block.addBlock(text, listBlock.leadingLineBreaks, isNested ? 1 : 2)
}

function writeListItem(
  writer: Writer,
  list: TextBlock,
  item: Node,
  marker: string,
) {
  const block = list.child({ reservedWidth: marker.length })
  writeInto(writer, block, () => writeNode(writer, item))
  const indent = `\n${' '.repeat(marker.length)}`
  list.addBlock(
    marker + block.toString().replaceAll('\n', indent),
    block.leadingLineBreaks,
    Math.max(block.pendingLineBreaks, 1),
  )
}

/** A cell of a layout table, which is left out when it is empty */
function writeCell(writer: Writer, cell: Element) {
  const block = writer.block.child()
  writeInto(writer, block, () => writeChildren(writer, cell))
  const text = block.toString()
  if (!text.trim()) return
  writer.block.addBlock(
    text,
    block.leadingLineBreaks,
    Math.max(block.pendingLineBreaks, 1),
  )
}

/** The lines of a cell of a data table, which are not wrapped */
function getCellLines(writer: Writer, cell: Element) {
  const block = new TextBlock({ width: Number.MAX_SAFE_INTEGER })
  writeInto(writer, block, () => writeChildren(writer, cell))
  return block
    .toString()
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => line.trimEnd())
}

function writeTable(writer: Writer, element: Element) {
  const table = element as HTMLTableElement
  if (!isLayoutTable(table)) {
    const text = tableToText(table, (cell) => getCellLines(writer, cell))
    if (text !== undefined) {
      writer.block.addBlock(text, 2, 2)
      return
    }
  }
  const block = writer.block.child({ leadingLineBreaks: 2 })
  writeInto(writer, block, () => writeChildren(writer, table))
  writer.block.addBlock(
    block.toString(),
    // The cells are blocks with one line break, the table keeps two
    Math.max(block.leadingLineBreaks, 2),
    Math.max(block.pendingLineBreaks, 2),
  )
}
