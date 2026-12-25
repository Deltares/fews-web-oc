// @vitest-environment jsdom
import { createApp, h, type App } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import TableCell from '@/components/table/TableCell.vue'
import type { TableData, TableSeriesData } from '@/lib/table/tableData'

describe('TableCell', () => {
  let app: App | undefined
  let container: HTMLElement

  afterEach(() => {
    app?.unmount()
    container.remove()
  })

  function mountCell(datum: Partial<TableSeriesData>) {
    const item: TableData = { date: new Date(0), series: datum }
    container = document.createElement('div')
    document.body.append(container)
    app = createApp({ render: () => h(TableCell, { id: 'series', item }) })
    app.mount(container)
    return container
  }

  it('shows a value without a mark when it is reliable', () => {
    const cell = mountCell({
      y: 6.42,
      flagQuality: 'RELIABLE',
      flagEdit: 'Reliable',
      flagColor: 'var(--flag-reliable-color)',
    })
    expect(cell.querySelector('.value')?.textContent).toBe('6.42')
    expect(cell.querySelector('svg')).toBeNull()
  })

  it.each([
    ['DOUBTFUL', 'Doubtful', 'triangle'],
    ['UNRELIABLE', 'Unreliable', 'diamond'],
  ] as const)(
    'gives a %s value a shape, its colour and a text',
    (flagQuality, flagEdit, shape) => {
      const cell = mountCell({
        y: 6.51,
        flagQuality,
        flagEdit,
        flagColor: 'var(--flag-test-color)',
      })
      const mark = cell.querySelector<SVGElement>('svg')
      expect(mark?.dataset.shape).toBe(shape)
      expect(mark?.style.fill).toBe('var(--flag-test-color)')
      expect(mark?.getAttribute('aria-hidden')).toBe('true')
      expect(cell.textContent).toContain(`${flagEdit}: 6.51`)
    },
  )

  it('draws a dash and no mark for a cell without a value', () => {
    const cell = mountCell({
      y: null,
      flagQuality: 'UNRELIABLE',
      flagEdit: 'Unreliable',
      flagOrigin: 'ORIGINAL',
      flagColor: 'var(--flag-unreliable-color)',
    })
    expect(cell.querySelector('svg')).toBeNull()
    const dash = cell.querySelector('.table-cell__dash')
    expect(dash?.textContent).toBe('–')
    expect(dash?.getAttribute('aria-hidden')).toBe('true')
    expect(cell.textContent).toContain('No value')
    expect(cell.querySelector('[data-name="ui-icon"]')).toBeNull()
  })

  it('keeps a mark on a missing value that was edited', () => {
    const cell = mountCell({
      y: null,
      flagQuality: 'UNRELIABLE',
      flagEdit: 'Unreliable',
      flagOrigin: 'CORRECTED',
      flagColor: 'var(--flag-unreliable-color)',
    })
    expect(cell.querySelector<SVGElement>('svg')?.dataset.shape).toBe('diamond')
    expect(
      cell.querySelector('[data-name="ui-icon"]')?.getAttribute('aria-label'),
    ).toBe('Edited')
  })

  it('keeps the comment mark on a missing value', () => {
    const cell = mountCell({
      y: null,
      flagQuality: 'RELIABLE',
      flagEdit: 'Reliable',
      flagOrigin: 'ORIGINAL',
      comment: 'Sensor replaced',
    })
    expect(cell.querySelector('svg')).toBeNull()
    expect(
      cell.querySelector('.comment-icon')?.getAttribute('aria-label'),
    ).toBe('Has a comment')
  })

  it('draws nothing for a time the series does not have', () => {
    const cell = mountCell({})
    expect(cell.querySelector('.table-cell-with-flag')).toBeNull()
  })
})
