// HTML white space; a no-break space is part of a word
const WORDS = /[^ \t\r\n\f\u200b]+/g
const LEADING_SPACE = /^[ \t\r\n\f\u200b]/
const TRAILING_SPACE = /[ \t\r\n\f\u200b]$/
const MIN_WIDTH = 20

export interface TextBlockOptions {
  /** Width at which the lines wrap */
  width: number
  /** Number of line breaks between this block and the text before it */
  leadingLineBreaks?: number
  /** Keeps the white space and does not wrap, as in <pre> */
  isPre?: boolean
}

/**
 * The plain text of one block: words that wrap at the width of the block, and
 * the blocks inside it.
 */
export class TextBlock {
  readonly width: number
  readonly isPre: boolean
  leadingLineBreaks: number
  /** Line breaks that come before the next text in this block */
  pendingLineBreaks = 0

  // Text that is finished, followed by the lines that are being wrapped
  private text = ''
  private lines: string[] = []
  private words: string[] = []
  private spaceLeft: number
  private pendingSpace = false

  constructor({
    width,
    leadingLineBreaks = 1,
    isPre = false,
  }: TextBlockOptions) {
    this.width = width
    this.spaceLeft = width
    this.leadingLineBreaks = leadingLineBreaks
    this.isPre = isPre
  }

  /** A block inside this one, `reservedWidth` narrower for its markers */
  child({
    reservedWidth = 0,
    leadingLineBreaks = 1,
    isPre = this.isPre,
  }: Partial<TextBlockOptions> & { reservedWidth?: number } = {}) {
    const width = Math.max(MIN_WIDTH, this.width - reservedWidth)
    return new TextBlock({ width, leadingLineBreaks, isPre })
  }

  addText(text: string, transform: (word: string) => string = (word) => word) {
    if (this.isPre) {
      this.text += text
      return
    }
    const words = text.match(WORDS) ?? []
    // White space between two blocks is not part of the text
    if (!text || (this.pendingLineBreaks && words.length === 0)) return
    if (this.pendingLineBreaks) this.startLines(this.pendingLineBreaks)
    this.pendingLineBreaks = 0

    const isSeparate = this.pendingSpace || LEADING_SPACE.test(text)
    for (const [index, word] of words.entries()) {
      if (index === 0 && !isSeparate) this.extendWord(transform(word))
      else this.addWord(transform(word))
    }
    this.pendingSpace =
      (this.pendingSpace && words.length === 0) || TRAILING_SPACE.test(text)
  }

  addLineBreak() {
    if (this.isPre) this.text += '\n'
    else this.startLines(1)
  }

  addBlock(text: string, leadingLineBreaks: number, trailing: number) {
    const before = this.toString()
    const lineBreaks = Math.max(this.pendingLineBreaks, leadingLineBreaks)
    this.lines = []
    this.words = []
    this.spaceLeft = this.width
    if (before) {
      this.text = before + '\n'.repeat(lineBreaks) + text
    } else {
      this.text = text
      this.leadingLineBreaks = lineBreaks
    }
    this.pendingLineBreaks = trailing
  }

  toString() {
    if (this.lines.length === 0 && this.words.length === 0) return this.text
    return this.text + [...this.lines, this.words.join(' ')].join('\n')
  }

  private startLines(count: number) {
    this.lines.push(this.words.join(' '))
    for (let i = 1; i < count; i++) this.lines.push('')
    this.words = []
    this.spaceLeft = this.width
  }

  // A word that is longer than the width is not split
  private addWord(word: string) {
    if (this.spaceLeft <= 0) this.startLines(1)
    let cost = word.length + (this.words.length ? 1 : 0)
    if (cost > this.spaceLeft && this.words.length) {
      this.startLines(1)
      cost = word.length
    }
    this.words.push(word)
    this.spaceLeft -= cost
  }

  /** Text that directly follows the last word, without white space */
  private extendWord(text: string) {
    const last = this.words.pop()
    if (last === undefined) {
      this.addWord(text)
      return
    }
    this.spaceLeft += last.length + (this.words.length ? 1 : 0)
    this.addWord(last + text)
  }
}
