// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import { getEditorHtml } from '@/components/reports/dynamic/editorHtml'
import { buildEditedReport } from '@/lib/dynamic-report/edits'

function edit(html: string) {
  return new DOMParser().parseFromString(
    buildEditedReport(html, getEditorHtml(html)),
    'text/html',
  )
}

describe('the report after the editor', () => {
  it('keeps the sections of a table with their attributes', () => {
    const { body } = edit(
      `<table class="t"><thead class="head"><tr><th>Station</th></tr></thead>
       <tbody><tr><td>A</td></tr></tbody><tfoot><tr><td>Sum</td></tr></tfoot></table>`,
    )
    expect(body.innerHTML.replace(/ (colspan|rowspan)="1"/g, '')).toBe(
      '<table class="t"><thead class="head"><tr><th>Station</th></tr></thead>' +
        '<tbody><tr><td>A</td></tr></tbody>' +
        '<tfoot><tr><td>Sum</td></tr></tfoot></table>',
    )
  })

  it('keeps a table with a caption as one table', () => {
    const table =
      '<table><caption class="title">Water levels</caption>' +
      '<thead><tr><th>Station</th></tr></thead>' +
      '<tbody><tr><td>A</td></tr></tbody></table>'
    const { body } = edit(table)
    expect(body.innerHTML.replace(/ (colspan|rowspan)="1"/g, '')).toBe(table)
  })

  it('keeps paragraphs of the report but adds none around other text', () => {
    const { body } = edit(
      '<div>text</div><table><tbody><tr><td>1</td><td><p>2</p></td></tr></tbody></table>',
    )
    expect(body.querySelector('div')?.innerHTML).toBe('text')
    const cells = Array.from(body.querySelectorAll('td'), (td) => td.innerHTML)
    expect(cells).toEqual(['1', '<p>2</p>'])
    // It is stable, so opening an edited report again changes nothing
    const html = getEditorHtml('<div>text</div>')
    expect(getEditorHtml(html)).toBe(html)
  })

  it('keeps the style sheets in the body of the report', () => {
    const { head, body } = edit(
      '<head><style>a{}</style></head><body><p>x</p><style>b{}</style><link rel="stylesheet" href="c.css"></body>',
    )
    expect(head.querySelectorAll('style, link')).toHaveLength(3)
    expect(body.innerHTML).toBe('<p>x</p>')
  })

  it.each([
    '<!DOCTYPE html>',
    '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">',
    '',
  ])('keeps the doctype "%s"', (doctype) => {
    const report = `${doctype}<html><head></head><body><p>x</p></body></html>`
    expect(buildEditedReport(report, '<p>y</p>')).toBe(
      `${doctype}<html><head></head><body><p>y</p></body></html>`,
    )
  })

  it('does not change a value in a protected part of the report', () => {
    const input =
      '<span data-input-type="number" data-time-series-index="0" data-time="t">1</span>'
    const html = buildEditedReport(
      `<p>${input}</p><div data-readonly="true">${input}</div>`,
      undefined,
      new Map([['0|t', { timeSeriesIndex: '0', time: 't', value: '2' }]]),
    )
    const values = new DOMParser()
      .parseFromString(html, 'text/html')
      .querySelectorAll('span')
    expect(Array.from(values, (span) => span.textContent)).toEqual(['2', '1'])
  })
})
