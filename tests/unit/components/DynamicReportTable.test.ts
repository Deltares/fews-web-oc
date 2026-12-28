// @vitest-environment jsdom
import { Editor } from '@tiptap/vue-3'
import { CellSelection } from '@tiptap/pm/tables'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { dynamicReportExtensions } from '@/components/reports/dynamic/dynamicReportExtensions'

const TABLE =
  '<table><caption>Levels</caption>' +
  '<thead><tr><th>H1</th><th>H2</th></tr></thead>' +
  '<tbody><tr><td>a1</td><td>a2</td></tr><tr><td>b1</td><td>b2</td></tr></tbody>' +
  '<tfoot><tr><td>f1</td><td>f2</td></tr></tfoot></table>'

const table = (...rows: string[][]) =>
  `<table><tbody>${rows
    .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`

describe('a table in the report editor', () => {
  let editor: Editor

  function open(content = TABLE) {
    editor = new Editor({ extensions: dynamicReportExtensions, content })
  }

  /** Position of the text in the report */
  function find(text: string): number {
    let found = -1
    editor.state.doc.descendants((node, position) => {
      if (node.isText && node.text === text) found = position
    })
    expect(found, text).toBeGreaterThan(-1)
    return found
  }

  const goTo = (text: string) => editor.commands.setTextSelection(find(text))
  const cellAtCursor = () => editor.state.selection.$from.parent.textContent

  function selectCells(from: string, to: string) {
    const position = (text: string) => {
      const $text = editor.state.doc.resolve(find(text))
      return $text.before($text.depth - 1)
    }
    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(editor.state.doc, position(from), position(to)),
      ),
    )
  }

  function press(key: string, shiftKey = false) {
    const event = new KeyboardEvent('keydown', { key, shiftKey })
    return !!editor.view.someProp('handleKeyDown', (handle) =>
      handle(editor.view, event),
    )
  }

  // jsdom has no ClipboardEvent
  const paste = (html: string) =>
    editor.view.pasteHTML(html, new Event('paste') as ClipboardEvent)

  /** The texts of the cells of each section */
  function sections() {
    const { body } = new DOMParser().parseFromString(
      editor.getHTML(),
      'text/html',
    )
    expect(body.querySelectorAll('table table')).toHaveLength(0)
    return Object.fromEntries(
      Array.from(body.querySelectorAll('thead, tbody, tfoot'), (section) => [
        section.tagName.toLowerCase(),
        Array.from(section.querySelectorAll('tr'), (row) =>
          Array.from(row.children, (cell) => cell.textContent),
        ),
      ]),
    )
  }

  const unchanged = {
    thead: [['H1', 'H2']],
    tbody: [
      ['a1', 'a2'],
      ['b1', 'b2'],
    ],
    tfoot: [['f1', 'f2']],
  }

  afterEach(() => editor.destroy())

  it('goes with Tab from one section to the next and back', () => {
    open()
    goTo('H2')
    for (const cell of ['a1', 'a2', 'b1', 'b2', 'f1', 'f2']) {
      expect(press('Tab')).toBe(true)
      expect(cellAtCursor()).toBe(cell)
    }
    for (const cell of ['f1', 'b2', 'b1', 'a2', 'a1', 'H2']) {
      expect(press('Tab', true)).toBe(true)
      expect(cellAtCursor()).toBe(cell)
    }
    expect(sections()).toEqual(unchanged)
  })

  it('adds a row with Tab only after the last cell of the table', () => {
    open()
    goTo('f2')
    press('Tab')
    expect(sections()).toEqual({
      ...unchanged,
      tfoot: [
        ['f1', 'f2'],
        ['', ''],
      ],
    })
  })

  it('leaves Tab outside a table to the browser', () => {
    open(`<p>text</p>${TABLE}`)
    goTo('text')
    expect(press('Tab')).toBe(false)
    goTo('Levels')
    expect(press('Tab')).toBe(false)
  })

  it('fills the cells with a pasted table', () => {
    open()
    goTo('a1')
    paste(table(['1', '2'], ['3', '4']))
    expect(sections()).toEqual({
      ...unchanged,
      tbody: [
        ['1', '2'],
        ['3', '4'],
      ],
    })
  })

  it('fills the cells with the sections of a pasted table with a caption', () => {
    open()
    goTo('H1')
    paste(
      '<table><caption>x</caption><thead><tr><th>1</th></tr></thead><tbody><tr><td>2</td></tr></tbody></table>',
    )
    expect(sections()).toEqual({
      ...unchanged,
      thead: [['1', 'H2']],
      tbody: [
        ['2', 'a2'],
        ['b1', 'b2'],
      ],
    })
  })

  it('goes on in the next sections and grows the whole table', () => {
    open()
    goTo('b2')
    paste(table(['1', '2'], ['3', '4'], ['5', '6']))
    expect(sections()).toEqual({
      thead: [['H1', 'H2', '']],
      tbody: [
        ['a1', 'a2', ''],
        ['b1', '1', '2'],
      ],
      tfoot: [
        ['f1', '3', '4'],
        ['', '5', '6'],
      ],
    })
    expect(cellAtCursor()).toBe('6')
    // It is one step to undo
    editor.commands.undo()
    expect(sections()).toEqual(unchanged)
  })

  it('cuts a pasted cell that goes over the end of a section', () => {
    open()
    goTo('H1')
    paste(
      '<table><tbody><tr><td rowspan="3">1</td><td>2</td></tr><tr><td>3</td></tr><tr><td>4</td></tr></tbody></table>',
    )
    expect(sections()).toEqual({
      ...unchanged,
      thead: [['1', '2']],
      tbody: [['', '3'], ['4']],
    })
  })

  it('fills selected cells, and does not paste in a protected table', () => {
    open()
    selectCells('a1', 'b2')
    paste(table(['1']))
    expect(sections().tbody).toEqual([
      ['1', '1'],
      ['1', '1'],
    ])
    editor.destroy()

    open(`<div data-readonly="true">${TABLE}</div>`)
    goTo('H1')
    paste(table(['1'], ['2']))
    expect(sections()).toEqual(unchanged)
  })

  it('removes the table when all of its cells are selected', () => {
    open(`<p>text</p>${table(['1', '2'])}`)
    selectCells('1', '2')
    expect(press('Delete')).toBe(true)
    expect(editor.getHTML()).toBe('<p>text</p>')
  })
})
