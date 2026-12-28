import { tableToText } from './tableToText'

const LINE_WIDTH = 130
const SKIPPED = new Set('iframe img script style template title'.split(' '))
// The elements with 0, 1 and 2 line breaks around them; other ones are inline
const BLOCKS = [
  '',
  'address article aside caption center dd details div dl dt fieldset figcaption figure footer form header legend li main menu nav section summary td th tr',
  'blockquote h1 h2 h3 h4 h5 h6 hr ol p pre table ul',
]
const LINE_BREAKS = new Map(
  BLOCKS.flatMap((names, count) =>
    names.split(' ').map((name) => [name, count] as const),
  ),
)

/** Text that wraps, in which every line starts with the same prefix */
class TextWriter {
  prefix = '' // Start of every line: an indent, or the `>` of a quote
  marker = '' // Start of the next line only: the marker of a list item
  isPre = false
  isUppercase = false
  /** The number of the next item of each ordered list */
  readonly numbers = new Map<Element, number>()

  private text = ''
  private word = ''
  private hasSpace = false
  private lineBreaks = 0
  private lineLength = 0

  constructor(private readonly width: number) {}

  addText(text: string) {
    // A no-break space is part of a word; <pre> only breaks at its newlines
    const separator = this.isPre ? /(\n)/ : /([ \t\r\n\f]+)/
    for (const [index, part] of text.split(separator).entries()) {
      // The odd parts are the separators
      if (index % 2 === 0) this.word += part
      else if (this.isPre) this.addLineBreak()
      else {
        this.flush()
        this.hasSpace = true
      }
    }
  }

  addLineBreak() {
    this.flush()
    this.lineBreaks++
  }

  /** At least this number of line breaks before the next text */
  startBlock(lineBreaks: number) {
    if (!lineBreaks) return
    this.flush()
    this.lineBreaks = Math.max(this.lineBreaks, lineBreaks)
  }

  /** Writes with a marker on the first line, and indented below it */
  indent(
    marker: string,
    write: () => void,
    prefix = ' '.repeat(marker.length),
  ) {
    const outer = { prefix: this.prefix, marker: this.marker }
    this.marker = (this.marker || this.prefix) + marker
    this.prefix += prefix
    write()
    this.flush()
    // Without text, the marker of the outer item waits for the next text
    this.marker &&= outer.marker
    this.prefix = outer.prefix
  }

  toString() {
    this.flush()
    return this.text
  }

  private flush() {
    if (!this.word) return
    const isFull =
      this.hasSpace && this.lineLength + this.word.length >= this.width
    let start = this.hasSpace ? ' ' : ''
    if (isFull || this.lineBreaks || !this.text) {
      if (this.text) this.text += '\n'.repeat(this.lineBreaks || 1)
      start = this.marker || this.prefix
      this.marker = ''
      this.lineLength = 0
    }
    this.text += start + this.word
    this.lineLength += start.length + this.word.length
    this.word = ''
    this.hasSpace = false
    this.lineBreaks = 0
  }
}

// The parsed document is not part of the page: no script runs, nothing loads
export function htmlToText(html: string) {
  const { body } = new DOMParser().parseFromString(html, 'text/html')
  return elementToText(body, LINE_WIDTH)
}

function elementToText(element: Element, width = Infinity) {
  const writer = new TextWriter(width)
  writeChildren(writer, element)
  return writer.toString()
}

function writeChildren(writer: TextWriter, element: Element) {
  for (const node of element.childNodes) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      writeElement(writer, node as Element)
    } else if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? ''
      writer.addText(writer.isUppercase ? text.toUpperCase() : text)
    }
  }
}

function writeElement(writer: TextWriter, element: Element) {
  const name = element.localName
  if (SKIPPED.has(name)) return

  // The report editor puts the text of a list item in a paragraph
  const isInItem = element.parentElement?.localName === 'li'
  const lineBreaks = Math.min(LINE_BREAKS.get(name) ?? 0, isInItem ? 1 : 2)
  const { isPre, isUppercase } = writer
  writer.isPre ||= name === 'pre'
  writer.isUppercase ||= /^h[1-6]$/.test(name)
  writer.startBlock(lineBreaks)

  const write = () => writeChildren(writer, element)
  if (name === 'table') writeTable(writer, element as HTMLTableElement)
  else if (name === 'li') writer.indent(getMarker(writer, element), write)
  else if (name === 'blockquote') writer.indent('> ', write, '> ')
  else if (name === 'br') writer.addLineBreak()
  else {
    if (name === 'hr') writer.addText('-'.repeat(40))
    write()
    if (name === 'a') writeAddress(writer, element)
  }

  writer.startBlock(lineBreaks)
  writer.isPre = isPre
  writer.isUppercase = isUppercase
}

function writeAddress(writer: TextWriter, link: Element) {
  const address = (link.getAttribute('href') ?? '').replace(/^mailto:/, '')
  if (!address || address.startsWith('#')) return
  writer.addText(link.textContent?.trim() ? ` [${address}]` : ` ${address}`)
}

function getMarker(writer: TextWriter, item: Element) {
  const list = item.parentElement
  if (list?.localName !== 'ol') return ' * '
  const number = writer.numbers.get(list) ?? (list as HTMLOListElement).start
  writer.numbers.set(list, number + 1)
  return ` ${number}. `
}

function writeTable(writer: TextWriter, table: HTMLTableElement) {
  const text = tableToText(table, (cell) => elementToText(cell))
  if (text === undefined) {
    writeChildren(writer, table)
    return
  }
  // As preformatted text, so that the rows are not wrapped
  writer.isPre = true
  writer.addText(text)
}
