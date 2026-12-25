import {
  type Editor,
  findParentNodeClosestToPos,
  type KeyboardShortcutCommand,
  Node,
} from '@tiptap/core'
import { Table } from '@tiptap/extension-table'
import { Fragment, type Node as ProseMirrorNode, Slice } from '@tiptap/pm/model'
import {
  EditorState,
  Plugin,
  Selection,
  TextSelection,
  type Transaction,
} from '@tiptap/pm/state'
import {
  __insertCells as insertCells,
  __pastedCells as getPastedCells,
  CellSelection,
  handlePaste,
  isInTable,
  moveCellForward,
  selectionCell,
  TableMap,
} from '@tiptap/pm/tables'
import type { EditorView } from '@tiptap/pm/view'

/**
 * The table of Tiptap puts all rows in one <tbody>, so the rules of a report
 * for its <thead> no longer apply. Here a table has sections, and each section
 * has the role of a table for the commands and selection of cells. What goes
 * from one section to the next, like Tab and pasting cells, is done here.
 */
export const ReportTable = Node.create({
  name: 'table',
  group: 'block',
  content: '(reportTableSection | reportTableCaption)*',
  isolating: true,
  parseHTML() {
    return [{ tag: 'table' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['table', HTMLAttributes, 0]
  },
})

export const ReportTableCaption = Node.create({
  name: 'reportTableCaption',
  content: 'block*',
  isolating: true,
  parseHTML() {
    return [{ tag: 'caption' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['caption', HTMLAttributes, 0]
  },
})

export const ReportTableSection = Table.extend({
  name: 'reportTableSection',
  group: '',
  content: 'tableRow*',
  addAttributes() {
    return {
      section: {
        default: 'tbody',
        parseHTML: (element) => element.tagName.toLowerCase(),
        rendered: false,
      },
    }
  },
  parseHTML() {
    return [{ tag: 'thead' }, { tag: 'tbody' }, { tag: 'tfoot' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [node.attrs.section, HTMLAttributes, 0]
  },
  addNodeView() {
    return null
  },
  addKeyboardShortcuts() {
    const shortcuts = this.parent?.() ?? {}
    return {
      ...shortcuts,
      // Adds a row only after the last section
      Tab: (props) =>
        props.editor.commands.goToNextCell() ||
        goToOtherSection(props.editor, 1) ||
        !!shortcuts.Tab?.(props),
      'Shift-Tab': (props) =>
        props.editor.commands.goToPreviousCell() ||
        goToOtherSection(props.editor, -1),
      Backspace: deleteTableWhenAllCellsSelected,
      'Mod-Backspace': deleteTableWhenAllCellsSelected,
      Delete: deleteTableWhenAllCellsSelected,
      'Mod-Delete': deleteTableWhenAllCellsSelected,
    }
  },
  addProseMirrorPlugins() {
    return [
      // Before the plugin of the table, which knows only one section
      new Plugin({
        props: {
          handlePaste: (view, event, slice) => paste(view, event, slice),
        },
      }),
      ...(this.parent?.() ?? []),
    ]
  },
})

const isCell = (node: ProseMirrorNode) =>
  ['cell', 'header_cell'].includes(node.type.spec.tableRole)

const isSection = (node: ProseMirrorNode) =>
  node.type.name === ReportTableSection.name

interface Section {
  node: ProseMirrorNode
  /** Position of its first row */
  start: number
}

/** The sections with rows of the table with its content at this position */
function getSections(doc: ProseMirrorNode, tableStart: number): Section[] {
  const sections: Section[] = []
  doc.resolve(tableStart).parent.forEach((node, offset) => {
    if (isSection(node) && node.childCount > 0) {
      sections.push({ node, start: tableStart + offset + 1 })
    }
  })
  return sections
}

function goToOtherSection(editor: Editor, direction: 1 | -1): boolean {
  const { state, view } = editor
  if (!isInTable(state)) return false
  const $cell = selectionCell(state)
  const sections = getSections(state.doc, $cell.start(-2))
  const index = sections.findIndex(({ start }) => start === $cell.start(-1))
  const section = sections[index + direction]
  if (!section) return false

  const cells: number[] = []
  section.node.descendants((node, position) => {
    if (isCell(node)) cells.push(section.start + position)
    return !isCell(node)
  })
  const cell = cells.at(direction === 1 ? 0 : -1)
  if (cell === undefined) return false
  const $target = state.doc.resolve(cell)
  view.dispatch(
    state.tr
      .setSelection(TextSelection.between($target, moveCellForward($target)))
      .scrollIntoView(),
  )
  return true
}

const deleteTableWhenAllCellsSelected: KeyboardShortcutCommand = ({
  editor,
}) => {
  const { selection, tr } = editor.state
  if (!(selection instanceof CellSelection)) return false
  const table = findParentNodeClosestToPos(
    selection.$anchorCell,
    (node) => node.type.name === ReportTable.name,
  )
  if (!table) return false
  let cellCount = 0
  table.node.descendants((node) => {
    if (isCell(node)) cellCount++
    return !isCell(node)
  })
  if (cellCount !== selection.ranges.length) return false
  editor.view.dispatch(
    tr.delete(table.pos, table.pos + table.node.nodeSize).scrollIntoView(),
  )
  return true
}

// ---- Paste ----
type CellArea = NonNullable<ReturnType<typeof getPastedCells>>

function paste(view: EditorView, event: ClipboardEvent, slice: Slice): boolean {
  if (!isInTable(view.state)) return false
  const rows = unwrapRows(slice)
  const area = getPastedCells(rows)
  if (!area) return false
  const { selection } = view.state
  const tableStart = selectionCell(view.state).start(-2)
  const isOneSection = getSections(view.state.doc, tableStart).length === 1
  if (selection instanceof CellSelection || isOneSection) {
    return handlePaste(view, event, rows)
  }
  view.dispatch(pasteOverSections(view.state, area))
  return true
}

/** The rows of a copied table, without its sections and caption */
function unwrapRows(slice: Slice): Slice {
  let { content, openStart, openEnd } = slice
  for (;;) {
    const nodes = content.content
    const isTable =
      nodes.length === 1 && nodes[0].type.name === ReportTable.name
    const isInsideTable =
      nodes.length > 0 &&
      nodes.every(
        (node) => isSection(node) || node.type.name === ReportTableCaption.name,
      )
    if (!isTable && !isInsideTable) break
    const inner = nodes.filter((node) => isTable || isSection(node))
    openStart = inner[0] === nodes[0] ? Math.max(0, openStart - 1) : 0
    openEnd = inner.at(-1) === nodes.at(-1) ? Math.max(0, openEnd - 1) : 0
    content = inner.reduce(
      (fragment, node) => fragment.append(node.content),
      Fragment.empty,
    )
  }
  return new Slice(content, openStart, openEnd)
}

/**
 * Fill the cells from the one with the cursor, also in the next sections. New
 * rows are added to the last section, and new columns to all of them.
 */
function pasteOverSections(state: EditorState, area: CellArea): Transaction {
  const $cell = selectionCell(state)
  const section = $cell.node(-1)
  const tableStart = $cell.start(-2)
  const { left, top } = TableMap.get(section).findCell(
    $cell.pos - $cell.start(-1),
  )
  const sections = getSections(state.doc, tableStart)
  const first = sections.findIndex(({ start }) => start === $cell.start(-1))

  // Without plugins, to collect all steps in one transaction
  const tr = state.tr
  let current = EditorState.create({ doc: state.doc })
  function apply(change: Transaction) {
    current = current.apply(change)
    change.steps.forEach((step) => tr.step(step))
  }

  apply(widenSections(current.tr, sections, left + area.width))
  const cells = createRows(section, area.rows)
  let pastedRows = 0
  for (let i = first; i < sections.length && pastedRows < area.height; i++) {
    const { node, start } = getSections(current.doc, tableStart)[i]
    const row = i === first ? top : 0
    const isLast = i === sections.length - 1
    const end = isLast
      ? area.height
      : Math.min(area.height, pastedRows + node.childCount - row)
    const rect = { left, top: row, right: left + 1, bottom: row + 1 }
    insertCells(current, apply, start, rect, takeRows(cells, pastedRows, end))
    pastedRows = end
  }

  // Cells can only be selected in one section, so put the cursor at the end
  const { selection } = current
  if (selection instanceof CellSelection) {
    const end =
      selection.$headCell.pos + selection.$headCell.nodeAfter!.nodeSize
    tr.setSelection(Selection.near(tr.doc.resolve(end - 1), -1))
  }
  return tr.scrollIntoView()
}

/** Add cells to the rows that have fewer columns */
function widenSections(
  tr: Transaction,
  sections: Section[],
  width: number,
): Transaction {
  const tableWidth = Math.max(
    ...sections.map(({ node }) => TableMap.get(node).width),
  )
  if (width <= tableWidth) return tr
  for (const { node, start } of sections) {
    const missing = width - TableMap.get(node).width
    node.forEach((row, offset) => {
      const type = row.lastChild?.type ?? node.type.schema.nodes.tableCell
      const cells = Array.from({ length: missing }, () => type.createAndFill()!)
      tr.insert(tr.mapping.map(start + offset + row.nodeSize - 1), cells)
    })
  }
  return tr
}

function createRows(section: ProseMirrorNode, rows: Fragment[]) {
  const { tableRow } = section.type.schema.nodes
  return section.type.create(
    null,
    rows.map((cells) => tableRow.create(null, cells)),
  )
}

/** Some of the rows; a cell over more rows is cut, with an empty cell below */
function takeRows(rows: ProseMirrorNode, from: number, to: number): CellArea {
  const map = TableMap.get(rows)
  const taken: Fragment[] = []
  for (let row = from; row < to; row++) {
    const cells: ProseMirrorNode[] = []
    for (let column = 0; column < map.width;) {
      const position = map.map[row * map.width + column]
      const cell = rows.nodeAt(position)!
      const { top, right, bottom } = map.findCell(position)
      if (row === Math.max(top, from)) {
        const attrs = { ...cell.attrs, rowspan: Math.min(bottom, to) - row }
        cells.push(
          top < from
            ? cell.type.createAndFill(attrs)!
            : cell.type.create(attrs, cell.content),
        )
      }
      column = right
    }
    taken.push(Fragment.from(cells))
  }
  return { width: map.width, height: to - from, rows: taken }
}
