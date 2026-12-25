import { Extension } from '@tiptap/core'
import {
  DOMParser,
  type Node,
  type ParseOptions,
  type Slice,
} from '@tiptap/pm/model'
import { restoreStyleAttributes } from '@/lib/css/blockedStyles'

class InlineStyleDOMParser extends DOMParser {
  override parse(dom: globalThis.Node, options?: ParseOptions): Node {
    restoreStyleAttributes(dom)
    return super.parse(dom, options)
  }

  override parseSlice(dom: globalThis.Node, options?: ParseOptions): Slice {
    restoreStyleAttributes(dom)
    return super.parseSlice(dom, options)
  }
}

/**
 * Parses content with a strict `style-src` Content Security Policy. It blocks
 * the `style` attributes in the HTML, so without this the editor would lose
 * what ProseMirror reads from `element.style`, such as bold, italic and
 * underlined text, also in the report that is saved.
 */
export const InlineStyleParser = Extension.create({
  name: 'inlineStyleParser',
  onBeforeCreate() {
    const { schema } = this.editor
    // DOMParser.fromSchema returns this parser: for the initial content,
    // commands that set or insert content, and the clipboard
    schema.cached.domParser = new InlineStyleDOMParser(
      schema,
      DOMParser.fromSchema(schema).rules,
    )
  },
})
