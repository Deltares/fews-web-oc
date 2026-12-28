import { describe, expect, test } from 'vite-plus/test'
import { buildReportFileName } from '@/lib/reports/reportFileName'

describe('buildReportFileName', () => {
  const item = {
    timeZero: '2026-12-24T00:00:00Z',
    moduleInstanceId: 'BasinReport',
  }

  test.each([
    ['text/html', 'html'],
    ['text/html; charset=utf-8', 'html'],
    ['application/pdf', 'pdf'],
    ['text/csv', 'csv'],
    ['application/octet-stream', 'html'],
    [undefined, 'html'],
  ])('gives %s the extension %s', (mimeType, extension) => {
    expect(buildReportFileName(item, mimeType)).toBe(
      `2026-12-24T00:00:00Z-BasinReport.${extension}`,
    )
  })
})
