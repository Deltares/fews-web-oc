import { Extension } from '@tiptap/core'
import { Plugin } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

/**
 * An `h1` of the report is a heading of the second level in the editor, as in
 * a report that is read, see `lowerPageHeadings`. Only a decoration: it is not
 * in the document, so not in the report that is saved.
 */
export const ReportHeadings = Extension.create({
  name: 'reportHeadings',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations({ doc }) {
            const decorations: Decoration[] = []
            doc.descendants((node, pos) => {
              if (node.type.name !== 'heading' || node.attrs.level !== 1) return
              decorations.push(
                Decoration.node(pos, pos + node.nodeSize, {
                  'aria-level': '2',
                }),
              )
            })
            return DecorationSet.create(doc, decorations)
          },
        },
      }),
    ]
  },
})
