// @vitest-environment jsdom
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { dynamicReportExtensions } from '@/components/reports/dynamic/dynamicReportExtensions'

const source =
  '<h1 id="title">Bulletin</h1><div><h1>Rivers</h1><h2>Levels</h2></div>'

describe('the headings of a report in the editor', () => {
  let editors: Editor[] = []

  function createEditor(extensions = dynamicReportExtensions) {
    const editor = new Editor({ extensions, content: source })
    editors.push(editor)
    return editor
  }

  afterEach(() => {
    for (const editor of editors) editor.destroy()
    editors = []
  })

  const levels = (editor: Editor) =>
    Array.from(editor.view.dom.querySelectorAll('h1, h2'), (heading) => [
      heading.textContent,
      heading.getAttribute('aria-level'),
    ])

  it('are below the heading of the page, also after an edit', () => {
    const editor = createEditor()
    expect(levels(editor)).toEqual([
      ['Bulletin', '2'],
      ['Rivers', '2'],
      ['Levels', null],
    ])
    editor.commands.insertContentAt(1, 'New ')
    editor.commands.insertContentAt(0, '<h1>First</h1>')
    expect(levels(editor).slice(0, 2)).toEqual([
      ['First', '2'],
      ['New Bulletin', '2'],
    ])
  })

  it('are the same in the report that is saved', () => {
    const editor = createEditor()
    const editorWithout = createEditor(
      dynamicReportExtensions.filter(({ name }) => name !== 'reportHeadings'),
    )
    expect(levels(editorWithout)[0]).toEqual(['Bulletin', null])
    expect(editor.getHTML()).toBe(editorWithout.getHTML())

    for (const { commands } of [editor, editorWithout]) {
      commands.insertContentAt(1, 'New ')
    }
    expect(editor.getHTML()).toContain('New Bulletin</h1>')
    expect(editor.getHTML()).toBe(editorWithout.getHTML())
    expect(editor.getHTML()).not.toContain('aria-level')
  })
})
