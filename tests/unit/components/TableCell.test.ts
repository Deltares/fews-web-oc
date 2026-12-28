// @vitest-environment jsdom
import { computed, createApp, h, ref, type App } from 'vue'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import TableCell from '@/components/table/TableCell.vue'
import {
  tableCellColumnsKey,
  tableCellPlacesKey,
} from '@/components/table/tableCellColumns'
import { createTableCells } from '@/lib/table/seriesCells'
import type { TableData, TableSeriesData } from '@/lib/table/tableData'

describe('TableCell', () => {
  let app: App | undefined
  let container: HTMLElement | undefined

  afterEach(() => {
    app?.unmount()
    container?.remove()
    container = undefined
  })

  /** What a screen reader gets of the cell: the names of its drawings */
  const names = (cell: HTMLElement) =>
    [...cell.querySelectorAll('[aria-label]')].map((element) =>
      element.getAttribute('aria-label'),
    )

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
      expect(mark?.dataset.flag).toBe(flagEdit.toLowerCase())
      // The line of the run has the name of the flag, once for the cell
      const line = cell.querySelector<HTMLElement>('.table-cell__run')
      expect(line?.dataset.run).toBe(flagEdit.toLowerCase())
      expect(line?.getAttribute('role')).toBe('img')
      expect(line?.getAttribute('aria-label')).toBe(flagEdit)
      expect(mark?.getAttribute('aria-hidden')).toBe('true')
      expect(names(cell)).toEqual([flagEdit])
      // The quality is a name, not text: copying the cell gives the value
      expect(cell.textContent).toBe('6.51')
    },
  )

  it('draws a box and no mark for a cell without a value', () => {
    const cell = mountCell({
      y: null,
      flagQuality: 'UNRELIABLE',
      flagEdit: 'Unreliable',
      flagOrigin: 'ORIGINAL',
      flagColor: 'var(--flag-unreliable-color)',
    })
    expect(cell.querySelector('.table-cell__mark')).toBeNull()
    const gap = cell.querySelector('.table-cell__gap')
    // The box is a drawing: the cell has no text to copy
    expect(gap?.getAttribute('role')).toBe('img')
    expect(gap?.getAttribute('aria-label')).toBe('No value')
    expect(cell.textContent).toBe('')
    expect(cell.querySelector('.table-cell__run')).toBeNull()
    expect(cell.querySelector('[data-name="ui-icon"]')).toBeNull()
  })

  const icons = (cell: HTMLElement) =>
    [...cell.querySelectorAll('[data-name="ui-icon"]')].map((icon) =>
      icon.getAttribute('aria-label'),
    )

  it.each([
    ['COMPLETED', 'UNRELIABLE', 'Unreliable'],
    ['CORRECTED', 'UNRELIABLE', 'Unreliable'],
    ['ORIGINAL', 'UNRELIABLE', 'Unreliable'],
    ['COMPLETED', 'DOUBTFUL', 'Doubtful'],
  ] as const)(
    'draws only the box for a cell without a value that is %s %s',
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

  it('draws the corner of a comment and no quality mark for a comment', () => {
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

  it('draws both marks for a value a user emptied with a comment', () => {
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
    'keeps the mark of a value whose flag is %s, with a pencil for its user',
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
      expect(names(cell)).toEqual(['Unreliable', 'Edited'])
      // The pencil is before the value, which is all the text of the cell
      expect(cell.textContent).toBe('6.51')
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
    const corner = cell.querySelector('.table-cell__comment')
    expect(corner?.getAttribute('aria-label')).toBe('Has a comment')
    expect(corner?.getAttribute('role')).toBe('img')
  })

  it('draws nothing for a time the series does not have', () => {
    const cell = mountCell({})
    expect(cell.querySelector('.table-cell-with-flag')).toBeNull()
  })

  describe('in a table, which knows the place of the cell in its series', () => {
    const hour = 3_600_000
    const unreliable = {
      flagQuality: 'UNRELIABLE',
      flagEdit: 'Unreliable',
    } as const
    /** Row 0 to 7 of one series; undefined is a time without an event */
    const column: (Partial<TableSeriesData> | undefined)[] = [
      { y: null, ...unreliable },
      { y: 1 },
      { y: null, ...unreliable },
      undefined,
      { y: 4, ...unreliable },
      { y: 5, ...unreliable },
      { y: 6, ...unreliable },
      { y: null, ...unreliable, comment: 'Station closed' },
    ]
    const rows: TableData[] = column.map((datum, index) => ({
      date: new Date(index * hour),
      ...(datum ? { series: datum } : {}),
    }))

    function mountRow(
      index: number,
      options: { descending?: boolean; firstRowInView?: number } = {},
    ) {
      container = document.createElement('div')
      document.body.append(container)
      app = createApp({
        render: () => h(TableCell, { id: 'series', item: rows[index] }),
      })
      app.provide(tableCellPlacesKey, {
        cells: ref(
          createTableCells(rows, ['series'], new Map([['series', hour]])),
        ),
        descending: ref(options.descending ?? false),
        firstRowInView: ref(options.firstRowInView ?? 0),
      })
      app.mount(container)
      return container
    }

    it('draws nothing before the first and after the last value', () => {
      const before = mountRow(0)
      expect(before.querySelector('[role="img"], svg')).toBeNull()
      expect(names(before)).toEqual([])
      expect(before.textContent).toBe('')
    })

    it('keeps the corner of a comment after the last value', () => {
      const after = mountRow(7)
      expect(names(after)).toEqual(['Has a comment'])
      expect(after.querySelector('.table-cell__gap')).toBeNull()
    })

    it('draws the box of a gap, also for a time that was due without an event', () => {
      expect(names(mountRow(2))).toEqual(['No value'])
      app?.unmount()
      const due = mountRow(3)
      expect(names(due)).toEqual(['No value'])
      expect(due.querySelector('.table-cell__mark')).toBeNull()
    })

    it('has the shape on the first cell of a run that is shown', () => {
      expect(mountRow(4).querySelector('.table-cell__mark')).not.toBeNull()
      app?.unmount()
      expect(mountRow(5).querySelector('.table-cell__mark')).toBeNull()
      expect(container?.querySelector('.table-cell__run')).not.toBeNull()
      expect(names(container!)).toEqual(['Unreliable'])
      app?.unmount()
      // The latest row first: the run is shown from row 6
      const last = mountRow(6, { descending: true })
      expect(last.querySelector('.table-cell__mark')).not.toBeNull()
      app?.unmount()
      expect(
        mountRow(4, { descending: true }).querySelector('.table-cell__mark'),
      ).toBeNull()
    })

    it('repeats the shape on the first row in view', () => {
      const cell = mountRow(5, { firstRowInView: 5 })
      expect(cell.querySelector('.table-cell__mark')).not.toBeNull()
      // Still one name for the cell
      expect(names(cell)).toEqual(['Unreliable'])
    })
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
