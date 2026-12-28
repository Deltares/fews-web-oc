import { babelParse, parse, walk } from 'vue/compiler-sfc'
import type { SFCBlock, SFCTemplateBlock } from 'vue/compiler-sfc'

type TemplateNode = NonNullable<SFCTemplateBlock['ast']>['children'][number]
type ElementNode = Extract<TemplateNode, { tag: string }>
type Prop = ElementNode['props'][number]
type Attribute = Extract<Prop, { nameLoc: unknown }>
type Directive = Exclude<Prop, Attribute>
type Expression = NonNullable<Directive['exp']>

export interface Position {
  line: number
  column: number
}

export interface VueScript {
  /** A .vue file with only a script: that of the source and its template */
  code: string
  /** The place in the source of a place in `code`. Both count from 1. */
  sourcePosition: (line: number, column: number) => Position
}

export class VueParseError extends Error {
  readonly position: Position

  constructor(message: string, position: Position) {
    super(message)
    this.position = position
  }
}

// The values of NodeTypes, a const enum that Vue does not export at run time
const ELEMENT = 1
const TEXT = 2
const COMMENT = 3
const INTERPOLATION = 5
const ATTRIBUTE = 6

const DIRECTIVE_COMMENT = /^\s*(?:oxlint|eslint)-(?:disable|enable)/
const NEXT_LINE = /^(\s*(?:oxlint|eslint)-disable)-next-line/

/** Script on the lines of its source, with the place that each part is from */
class ScriptWriter {
  private readonly lineStarts = [0]
  private readonly lines = ['']
  private readonly segments: {
    column: number
    offset: number
    isCopy: boolean
  }[][] = [[]]

  constructor(source: string) {
    for (let i = 0; i < source.length; i++) {
      if (source[i] === '\n') this.lineStarts.push(i + 1)
    }
  }

  get code(): string {
    return `${this.lines.join('\n')}\n</script>\n`
  }

  /** The place of an offset in the source */
  positionOf(offset: number): Position {
    let low = 0
    let high = this.lineStarts.length
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (this.lineStarts[middle] <= offset) low = middle
      else high = middle
    }
    return { line: low + 1, column: offset - this.lineStarts[low] + 1 }
  }

  /** Add empty lines until the line of this offset */
  goTo(offset: number): void {
    const { line } = this.positionOf(offset)
    while (this.lines.length < line) this.newLine()
  }

  /** Script that is not in the source. A problem in it is one of `offset`. */
  add(text: string, offset: number): void {
    this.append(text, offset, false)
  }

  /**
   * Text that is in the source at `start`. With `isInline` it stays on one line.
   */
  copy(start: number, text: string, isInline = false): void {
    let offset = start
    for (const [i, line] of text.split('\n').entries()) {
      if (i > 0 && isInline) this.append(' ', offset, false)
      else if (i > 0) this.newLine()
      this.append(line, offset, true)
      offset += line.length + 1
    }
  }

  sourcePosition(line: number, column: number): Position {
    for (let i = Math.min(line, this.lines.length) - 1; i >= 0; i--) {
      const segment = this.segments[i].findLast(
        (s) => i < line - 1 || s.column < column,
      )
      if (!segment) continue
      const { offset, isCopy } = segment
      const distance = i === line - 1 ? column - 1 - segment.column : 0
      return this.positionOf(offset + (isCopy ? distance : 0))
    }
    return { line: 1, column: 1 }
  }

  private newLine(): void {
    this.lines.push('')
    this.segments.push([])
  }

  private append(text: string, offset: number, isCopy: boolean): void {
    const last = this.lines.length - 1
    this.segments[last].push({
      column: this.lines[last].length,
      offset,
      isCopy,
    })
    this.lines[last] += text
  }
}

/**
 * Writes the template of a .vue file as script, because Oxlint only reads
 * script. An attribute becomes one of JSX, which the class rules of
 * `@shadcn/lint` know, and other expressions become statements. The script
 * stays, because a class in the template can be a constant of the script.
 */
export function vueToScript(source: string, filename: string): VueScript {
  const writer = new ScriptWriter(source)
  const { descriptor, errors } = parse(source, {
    filename,
    sourceMap: false,
    ignoreEmpty: false,
    templateParseOptions: { comments: true },
  })
  for (const error of errors) {
    const offset = ('loc' in error && error.loc?.start.offset) || 0
    throw new VueParseError(error.message, writer.positionOf(offset))
  }

  const { template, script, scriptSetup } = descriptor
  const isHtml = !template?.lang || template.lang === 'html'
  if (template && (!isHtml || template.src || !template.ast)) {
    throw new VueParseError(
      'Only a template of HTML in the file itself can be checked.',
      writer.positionOf(template.loc.start.offset),
    )
  }

  writer.add(`<script ${scriptSetup ? 'setup ' : ''}lang="tsx">`, 0)
  const blocks: [SFCBlock | null, () => void][] = [
    [template, () => writeChildren(template?.ast?.children ?? [], writer)],
    [script, () => writeScript(script!, writer)],
    [scriptSetup, () => writeScript(scriptSetup!, writer)],
  ]
  blocks
    .filter(([block]) => block)
    .sort(([a], [b]) => a!.loc.start.offset - b!.loc.start.offset)
    .forEach(([, write]) => write())

  return {
    code: writer.code,
    sourcePosition: (line, column) => writer.sourcePosition(line, column),
  }
}

/** `<T>(a: T) => a` and `<T>a` are JSX in the script that we write */
function writeScript({ content, loc }: SFCBlock, writer: ScriptWriter): void {
  const start = loc.start.offset
  const edits: { from: number; to: number; text: string }[] = []
  if (/(?:^|[^\w\s])\s*<|\b(?:async|return)\s*</.test(content)) {
    let ast
    try {
      ast = babelParse(content, {
        sourceType: 'module',
        plugins: ['typescript', 'decorators-legacy'],
      })
    } catch {
      // Oxlint reports what is wrong
    }
    if (ast) {
      walk(ast, {
        enter(node: unknown) {
          // The types of `walk` are for JavaScript only
          const { type, typeParameters, expression, start } = node as any
          const params = typeParameters?.params
          if (type === 'ArrowFunctionExpression' && params?.length === 1) {
            edits.push({ from: params[0].end, to: params[0].end, text: ',' })
          }
          if (type === 'TSTypeAssertion') {
            edits.push({ from: start, to: expression.start, text: '' })
          }
        },
      })
    }
  }

  writer.goTo(start)
  writer.add(';', start)
  let from = start
  for (const edit of edits.sort((a, b) => a.from - b.from)) {
    writer.copy(from, content.slice(from - start, edit.from))
    writer.add(edit.text, start + edit.from)
    from = start + edit.to
    writer.goTo(from)
  }
  writer.copy(from, content.slice(from - start))
}

function writeChildren(nodes: TemplateNode[], writer: ScriptWriter): void {
  /** Ends a comment that is about the whole tag or interpolation after it */
  let enable = ''
  for (const [i, node] of nodes.entries()) {
    if (node.type === COMMENT) {
      const next = nodes
        .slice(i + 1)
        .find(({ type, loc }) => type !== TEXT || loc.source.trim())
      enable = writeComment(node, next, writer) || enable
    } else if (node.type === INTERPOLATION) {
      writeStatement(node.content as Expression, writer)
      if (enable) writer.add(enable, node.loc.end.offset)
      enable = ''
    } else if (node.type === ELEMENT) {
      writeElement(node, enable, writer)
      enable = ''
    }
  }
}

/**
 * A comment cannot be between the attributes of a tag. So a comment for the
 * next line is about the whole tag, if that has more lines.
 */
function writeComment(
  { content, loc }: Extract<TemplateNode, { type: 3 }>,
  next: TemplateNode | undefined,
  writer: ScriptWriter,
): string {
  if (!DIRECTIVE_COMMENT.test(content)) return ''
  const isRange = NEXT_LINE.test(content) && endOfTag(next) > loc.end.line + 1
  const text = content
    .replace(NEXT_LINE, isRange ? '$1' : '$&')
    .replace(/\s+/g, ' ')
    .replaceAll('*/', '* /')
  writer.goTo(loc.end.offset)
  writer.add(`;/*${text}*/`, loc.start.offset)
  if (!isRange) return ''
  return `;/*${text.replace('-disable', '-enable').replace(/\s-{2,}\s.*/, ' ')}*/`
}

/** The last line with an attribute of the tag, or of an interpolation */
function endOfTag(node: TemplateNode | undefined): number {
  if (node?.type === INTERPOLATION) return node.loc.end.line
  if (node?.type !== ELEMENT) return 0
  return node.props.at(-1)?.loc.end.line ?? 0
}

function writeElement(
  node: ElementNode,
  enable: string,
  writer: ScriptWriter,
): void {
  const start = node.loc.start.offset
  const directives = node.props.filter((prop) => prop.type !== ATTRIBUTE)
  const loop = directives.find(({ name }) => name === 'for')?.forParseResult
  const slot = directives.find(({ name }) => name === 'slot')?.exp

  writer.goTo(start)
  if (loop) {
    const { value, key, index } = loop
    writeFunctionStart([value, key, index], start, writer)
  }
  const tag = jsxTag(node.tag)
  for (const prop of node.props) {
    if (prop.type === ATTRIBUTE) writeAttribute(prop, tag, writer)
    else writeDirective(prop, tag, writer)
  }
  if (slot) writeFunctionStart([slot], start, writer)
  if (enable) writer.add(enable, start)
  writeChildren(node.children, writer)
  const end = [loop, slot].filter(Boolean).map(() => '});')
  if (end.length) writer.add(end.join(''), start)
}

/**
 * The variables of `v-for` and slots, so they are not those of the script. They
 * are on one line, because the attributes before them come after this.
 */
function writeFunctionStart(
  parameters: (object | undefined)[],
  offset: number,
  writer: ScriptWriter,
): void {
  writer.add(';((', offset)
  for (const parameter of parameters) {
    if (!parameter) continue
    writeExpression(parameter as Expression, writer, true)
    writer.add(',', offset)
  }
  writer.add(') => {', offset)
}

function writeAttribute(
  { name, value, loc }: Attribute,
  tag: string,
  writer: ScriptWriter,
): void {
  if (!value) return
  const start = loc.start.offset
  writer.goTo(start)
  writer.add(`;<${tag} `, start)
  writer.copy(start, jsxName(name))
  writer.add('=', start)
  const hasQuotes = /^["']/.test(value.loc.source)
  if (!hasQuotes) writer.add('"', value.loc.start.offset)
  writer.copy(value.loc.start.offset, value.loc.source)
  writer.add(`${hasQuotes ? '' : '"'}/>`, start)
}

function writeDirective(
  { name, arg, exp, loc, forParseResult }: Directive,
  tag: string,
  writer: ScriptWriter,
): void {
  const start = loc.start.offset
  const isStatic = arg && 'isStatic' in arg && arg.isStatic
  if (arg && !isStatic) writeStatement(arg, writer)
  if (forParseResult) {
    writeStatement(forParseResult.source as Expression, writer)
    return
  }
  // The parameters of a slot are written with its children
  if (!exp || name === 'slot') return
  const isSpread = name === 'bind' && !arg
  const bound = name === 'bind' && isStatic ? arg.content : ''
  // The class rules skip a constant that also goes to another attribute,
  // because that could change it. A template does not, so hide it from them.
  const isConstant = /^\s*[\w$]+\s*$/.test(exp.loc.source)
  if (isConstant && !isSpread && !/class|style/i.test(bound)) {
    writeStatement(exp, writer)
    return
  }

  const write = (before: string, after: string) => {
    writer.goTo(start)
    writer.add(`;<${tag} ${before}`, start)
    writeExpression(exp, writer)
    writer.add(`${after}/>`, start)
  }
  const isStatement =
    name === 'on' && arg && !/^\s*(async\s+)?function\b/.test(exp.loc.source)
  if (isStatement) write('v={async ($event) => {', '}}')
  else if (isSpread) write('{...(', ')}')
  // Of an object, the keys are the classes, as in the arguments of `cn`
  else if (bound === 'class') write('class={cn(', ')}')
  else write(`${jsxName(bound)}={`, '}')
}

function writeStatement(expression: Expression, writer: ScriptWriter): void {
  const start = expression.loc.start.offset
  writer.goTo(start)
  writer.add(';(', start)
  writeExpression(expression, writer)
  writer.add(');', start)
}

function writeExpression(
  expression: Expression,
  writer: ScriptWriter,
  isInline = false,
): void {
  const { loc } = expression
  const content = 'content' in expression ? expression.content : loc.source
  // A dynamic argument has brackets around it. The content is not in the source
  // if that has entities, such as &amp;: then the column is not exact.
  const start =
    loc.start.offset + Math.max(0, loc.source.indexOf(content as string))
  if (!isInline) writer.goTo(start)
  writer.copy(start, content as string, isInline)
}

function jsxTag(tag: string): string {
  // A tag with a hyphen is a component, which JSX only knows by its capital
  const name = tag.includes('-')
    ? tag.replace(/(?:^|-+)(\w?)/g, (_, letter) => letter.toUpperCase())
    : tag
  return /^[a-z][\w.]*$/i.test(name) ? name : 'v'
}

function jsxName(name: string): string {
  return /^[a-z_$][\w$-]*$/i.test(name) ? name : 'v'
}
