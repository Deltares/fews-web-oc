import { Editor } from '@tiptap/core'
import { sanitizeDynamicReport } from '@/lib/dynamic-report/sanitize'
import { dynamicReportExtensions } from './dynamicReportExtensions'

/** The content of a report as the editor gets it, without its style sheets */
export function getEditorContent(html: string): string {
  const content = document.createElement('div')
  const report = sanitizeDynamicReport(html)
  if (report) content.appendChild(report.fragment)
  return content.innerHTML
}

/** The HTML that the editor makes of a report without any edit */
export function getEditorHtml(html: string): string {
  const editor = new Editor({
    element: null,
    extensions: dynamicReportExtensions,
    content: getEditorContent(html),
  })
  const editorHtml = editor.getHTML()
  editor.destroy()
  return editorHtml
}
