import { extensions } from '@/components/reports/tiptap/extensions'
import CustomImage from '@/components/reports/tiptap/CustomImage'
import { DynamicReportInput } from './dynamicReportInput'
import { ReportReadonly } from './reportReadonly'
import { ReportCaret } from './reportCaret'
import { ReportHeadings } from './reportHeadings'
import { Extension, Mark, Node } from '@tiptap/core'
import {
  ReportTable,
  ReportTableCaption,
  ReportTableSection,
} from './reportTable'
import { IMPLICIT_PARAGRAPH_ATTRIBUTE } from '@/lib/dynamic-report/edits'

const ReportSpan = Mark.create({
  name: 'reportSpan',
  parseHTML() {
    return [{ tag: 'span[class], span[id], span[style], span[data-status]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0]
  },
})

const ReportHeader = Node.create({
  name: 'reportHeader',
  group: 'block',
  content: 'block*',
  parseHTML() {
    return [{ tag: 'header' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['header', HTMLAttributes, 0]
  },
})

const ReportAttributes = Extension.create({
  name: 'reportAttributes',
  addGlobalAttributes() {
    return [
      {
        types: [
          'reportSpan',
          'reportHeader',
          'reportTableSection',
          'reportTableCaption',
          'article',
          'small',
        ],
        attributes: {
          class: { default: null },
          style: { default: null },
          id: { default: null },
          dataSet: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              Object.fromEntries(
                Object.entries(element.dataset).filter(
                  ([key]) => key !== 'editorCaret',
                ),
              ),
            renderHTML: (attributes) =>
              Object.fromEntries(
                Object.entries(attributes.dataSet ?? {}).map(([key, value]) => [
                  `data-${key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())}`,
                  value,
                ]),
              ),
          },
        },
      },
      {
        types: ['paragraph'],
        attributes: {
          // Only paragraphs in the HTML of the report are parsed
          implicit: {
            default: true,
            parseHTML: (element: HTMLElement) =>
              element.hasAttribute(IMPLICIT_PARAGRAPH_ATTRIBUTE),
            renderHTML: (attributes) =>
              attributes.implicit ? { [IMPLICIT_PARAGRAPH_ATTRIBUTE]: '' } : {},
          },
        },
      },
      {
        types: ['tableHeader'],
        attributes: {
          scope: {
            default: null,
            parseHTML: (element: HTMLElement) => element.getAttribute('scope'),
          },
        },
      },
    ]
  },
})

export const dynamicReportExtensions = [
  ...extensions.filter(
    (extension) => !['image', 'header', 'table'].includes(extension.name),
  ),
  ReportTable,
  ReportTableSection,
  ReportTableCaption,
  CustomImage.configure({
    inline: true,
    allowBase64: true,
    resize: { enabled: true },
  }),
  DynamicReportInput,
  ReportSpan,
  ReportHeader,
  ReportAttributes,
  ReportReadonly,
  ReportCaret,
  ReportHeadings,
]
