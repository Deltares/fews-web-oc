// @vitest-environment jsdom
import { computed, createApp, h, type App } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import TableCell from '@/components/table/TableCell.vue'
import { tableCellColumnsKey } from '@/components/table/tableCellColumns'
import type { TableData, TableSeriesData } from '@/lib/table/tableData'

describe('TableCell', () => {
  let app: App | undefined
  let container: HTMLElement | undefined

  afterEach(() => {
    app?.unmount()
    container?.remove()
    container = undefined
  })

  function mountCell(datum: Partial<TableSeriesData>, decimals?: number) {
    const item: TableData = { date: new Date(0), series: datum }
    container = document.createElement('div')
    document.body.append(container)
    app = createApp({ render: () => h(TableCell, { id: 'series', item }) })
    if (decimals !== undefined) {
      app.provide(
        tableCellColumnsKey,
        computed(() => new Map([['series', { decimals, startsGroup: false }]])),
      )
    }
    app.mount(container)
    return container
  }

  it('takes only its column and its row as props', () => {
    // The table draws every cell in view again for each scroll step. What
    // belongs to the column (decimals, start of a group) comes from the
    // table by injection, so it is not compared for each cell and frame.
    const props = (TableCell as unknown as { props: Record<string, unknown> })
      .props
    expect(Object.keys(props).sort()).toEqual(['id', 'item'])
  })

  it('shows a value without a mark when it is reliable', () => {
    const cell = mountCell({
      y: 6.42,
      flagQuality: 'RELIABLE',
      flagEdit: 'Reliable',
      flagColor: 'var(--flag-reliable-color)',
    })
    expect(cell.querySelector('.value')?.textContent).toBe('6.42')
    expect(cell.querySelector('.table-cell__mark')).toBeNull()
  })

  it.each([
    ['DOUBTFUL', 'Doubtful', 'triangle'],
    ['UNRELIABLE', 'Unreliable', 'diamond'],
  ] as const)(
    'gives a %s value a shape, its colour and a name',
    (flagQuality, flagEdit, shape) => {
      const cell = mountCell({
        y: 6.51,
        flagQuality,
        flagEdit,
        flagColor: 'var(--flag-test-color)',
      })
      const mark = cell.querySelector<SVGElement>('.table-cell__mark')
      expect(mark?.dataset.shape).toBe(shape)
      expect(mark?.style.fill).toBe('var(--flag-test-color)')
      expect(mark?.getAttribute('role')).toBe('img')
      expect(mark?.getAttribute('aria-label')).toBe(flagEdit)
      // The quality is a name, not text: copying the cell gives the value
      expect(cell.textContent).toBe('6.51')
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
    expect(cell.querySelector('.table-cell__mark')).toBeNull()
    const dash = cell.querySelector('.table-cell__dash')
    // The dash is a drawing: the cell has no text to copy
    expect(dash?.tagName.toLowerCase()).toBe('svg')
    expect(dash?.getAttribute('role')).toBe('img')
    expect(dash?.getAttribute('aria-label')).toBe('No value')
    expect(cell.textContent).toBe('')
    expect(cell.querySelector('[data-name="ui-icon"]')).toBeNull()
  })

  const icons = (cell: HTMLElement) =>
    [...cell.querySelectorAll('[data-name="ui-icon"]')].map((icon) =>
      icon.getAttribute('aria-label'),
    )
  /** What a screen reader gets of the cell: the names of its drawings */
  const names = (cell: HTMLElement) =>
    [...cell.querySelectorAll('[aria-label]')].map((element) =>
      element.getAttribute('aria-label'),
    )

  it.each([
    ['COMPLETED', 'UNRELIABLE', 'Unreliable'],
    ['CORRECTED', 'UNRELIABLE', 'Unreliable'],
    ['ORIGINAL', 'UNRELIABLE', 'Unreliable'],
    ['COMPLETED', 'DOUBTFUL', 'Doubtful'],
  ] as const)(
    'draws only the dash for a cell without a value that is %s %s',
    (flagOrigin, flagQuality, flagEdit) => {
      const cell = mountCell({
        y: null,
        flagQuality,
        flagEdit,
        flagOrigin,
        flagColor: 'var(--flag-unreliable-color)',
      })
      expect(cell.querySelector('.table-cell__mark')).toBeNull()
      expect(icons(cell)).toEqual([])
      // Nobody edited it, and it must not be read as if
      expect(names(cell)).toEqual(['No value'])
    },
  )

  it('draws a pencil and no quality mark when a user emptied the value', () => {
    const cell = mountCell({
      y: null,
      flagQuality: 'UNRELIABLE',
      flagEdit: 'Unreliable',
      flagOrigin: 'COMPLETED',
      flagColor: 'var(--flag-unreliable-color)',
      user: 'forecaster',
    })
    expect(cell.querySelector('.table-cell__mark')).toBeNull()
    expect(names(cell)).toEqual(['Edited', 'No value'])
  })

  it('draws the comment icon and no quality mark for a comment', () => {
    const cell = mountCell({
      y: null,
      flagQuality: 'UNRELIABLE',
      flagEdit: 'Unreliable',
      flagOrigin: 'COMPLETED',
      comment: 'Sensor replaced',
    })
    expect(cell.querySelector('.table-cell__mark')).toBeNull()
    expect(names(cell)).toEqual(['Has a comment', 'No value'])
  })

  it('draws both icons for a value a user emptied with a comment', () => {
    const cell = mountCell({
      y: null,
      flagQuality: 'UNRELIABLE',
      flagEdit: 'Unreliable',
      flagOrigin: 'CORRECTED',
      comment: 'Sensor replaced',
      user: 'forecaster',
    })
    expect(cell.querySelector('.table-cell__mark')).toBeNull()
    expect(names(cell)).toEqual(['Has a comment', 'Edited', 'No value'])
  })

  it.each(['COMPLETED', 'CORRECTED', 'ORIGINAL'] as const)(
    'keeps the mark of a value whose flag is %s, without a pencil',
    (flagOrigin) => {
      const cell = mountCell({
        y: 6.51,
        flagQuality: 'UNRELIABLE',
        flagEdit: 'Unreliable',
        flagOrigin,
        flagColor: 'var(--flag-unreliable-color)',
        user: 'forecaster',
      })
      expect(
        cell.querySelector<SVGElement>('.table-cell__mark')?.dataset.shape,
      ).toBe('diamond')
      expect(names(cell)).toEqual(['Unreliable'])
    },
  )

  it('keeps the comment mark on a missing value', () => {
    const cell = mountCell({
      y: null,
      flagQuality: 'RELIABLE',
      flagEdit: 'Reliable',
      flagOrigin: 'ORIGINAL',
      comment: 'Sensor replaced',
    })
    expect(cell.querySelector('.table-cell__mark')).toBeNull()
    expect(
      cell.querySelector('.comment-icon')?.getAttribute('aria-label'),
    ).toBe('Has a comment')
  })

  it('draws nothing for a time the series does not have', () => {
    const cell = mountCell({})
    expect(cell.querySelector('.table-cell-with-flag')).toBeNull()
  })

  it('draws the zeros of its column after the value, which stays as it is', () => {
    const cell = mountCell({ y: 6.4, flagQuality: 'RELIABLE' }, 3)
    expect(cell.textContent).toBe('6.4')
    // Drawn by CSS from the attribute, so it is not text of the cell
    const value = cell.querySelector<HTMLElement>('.value')
    expect(value?.dataset.padding).toBe('00')
    expect(value?.children).toHaveLength(0)
  })
})
