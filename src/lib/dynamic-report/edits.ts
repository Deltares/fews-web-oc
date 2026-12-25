import { type DynamicReportEdit, getEditKey } from './nodes'
import { sanitizeDynamicReport } from './sanitize'

export type ReportValues = ReadonlyMap<string, DynamicReportEdit>

/**
 * Marks a paragraph that the editor put around text which had no paragraph in
 * the report, such as the text of a table cell. It must not get the margins of
 * a real paragraph, and is removed again from the edited report.
 */
export const IMPLICIT_PARAGRAPH_ATTRIBUTE = 'data-report-implicit'

/** The value inputs in the report that can be edited */
function findValueElements(root: ParentNode) {
  return Array.from(
    root.querySelectorAll<HTMLElement>('[data-input-type]'),
  ).flatMap((element) => {
    const { timeSeriesIndex, time } = element.dataset
    if (!timeSeriesIndex || !time) return []
    if (element.closest('[data-readonly="true"]')) return []
    return [{ element, key: getEditKey({ timeSeriesIndex, time }) }]
  })
}

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html')
}

/** The values in the report, by the key of their input */
export function getReportValues(html: string): Map<string, string> {
  return new Map(
    findValueElements(parse(html)).map(({ element, key }) => [
      key,
      element.textContent?.trim() ?? '',
    ]),
  )
}

/**
 * The report with its edits: the edited body, if there is one, and the values
 * that were typed in the inputs of the report.
 */
export function buildEditedReport(
  html: string,
  editedBody: string | undefined,
  values: ReportValues = new Map(),
): string {
  if (editedBody === undefined && values.size === 0) return html
  const report = parse(html)
  const content =
    editedBody === undefined ? undefined : sanitizeDynamicReport(editedBody)
  if (content) {
    removeImplicitParagraphs(content.fragment)
    // Style sheets in the body are not part of the edited content
    report.head.append(...report.body.querySelectorAll('style, link'))
    report.body.replaceChildren(content.fragment)
  }
  for (const { element, key } of findValueElements(report)) {
    const edit = values.get(key)
    if (edit) element.textContent = edit.value
  }
  // Without its doctype a browser shows a saved report in quirks mode
  const doctype = report.doctype
    ? new XMLSerializer().serializeToString(report.doctype)
    : ''
  return doctype + report.documentElement.outerHTML
}

function removeImplicitParagraphs(root: ParentNode): void {
  root
    .querySelectorAll(`p[${IMPLICIT_PARAGRAPH_ATTRIBUTE}]`)
    .forEach((paragraph) => {
      paragraph.removeAttribute(IMPLICIT_PARAGRAPH_ATTRIBUTE)
      const isOnlyContent =
        paragraph.parentElement?.childElementCount === 1 &&
        paragraph.attributes.length === 0
      if (isOnlyContent) paragraph.replaceWith(...paragraph.childNodes)
    })
}
