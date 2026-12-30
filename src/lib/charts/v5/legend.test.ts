import { describe, expect, it } from 'vite-plus/test'
import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import {
  fitEntries,
  fitWider,
  getChartLegend,
  shortenAtWord,
  shortenUnit,
  splitName,
} from './legend'

const line = { type: 'line', stroke: '#123456', strokeWidth: 2 } as const

function entry(id: string, label = id, more: Partial<LegendEntry> = {}) {
  return {
    id,
    markId: id,
    label,
    symbol: line,
    visibility: 'visible',
    disabled: false,
    children: [],
    ...more,
  } as LegendEntry
}

const inMeters = () => 'm'

describe('getChartLegend', () => {
  it('has the shared part of the names and the unit as title', () => {
    const { title, items } = getChartLegend(
      [
        entry('a', 'Water level North Pier [1] Forecast'),
        entry('b', 'Water level South Pier [1] Forecast'),
      ],
      inMeters,
      'Forecast [1]: made-up run',
    )
    expect(title).toBe('Water level [m]')
    expect(items.map((item) => item.shortName)).toEqual([
      'North Pier Forecast',
      'South Pier Forecast',
    ])
    expect(items[0]).toMatchObject({
      name: 'Water level North Pier [1] Forecast',
      runText: 'Forecast [1]: made-up run',
      hidden: false,
      interactive: true,
    })
  })

  it.each([
    ['nothing is shared', ['Level North', 'Wind South'], ['m', 'm']],
    ['it is wrong for one', ['Level A', 'Level B', 'Wind'], ['m', 'm', 'm']],
    ['the units differ', ['Level A', 'Level B'], ['m', 'cm']],
    ['there is one series', ['Level North'], ['m']],
  ])('has full names and no title when %s', (_, names, units) => {
    const { title, items } = getChartLegend(
      names.map((name, index) => entry(`${index}`, name)),
      (id) => units[Number(id)],
    )
    expect(title).toBeUndefined()
    expect(items.map((item) => item.shortName)).toEqual(names)
    expect(items.map((item) => item.unit)).toEqual(units)
  })

  it('has the order of the display, also when it is drawn otherwise', () => {
    const names = ['10:daily', '2:hourly:0', '0:level:0'].map((id, index) =>
      entry(id, `Name ${index}`),
    )
    expect(
      getChartLegend(names, inMeters).items.map(({ name }) => name),
    ).toEqual(['Name 2', 'Name 1', 'Name 0'])
  })

  it('leaves out marks without a name', () => {
    expect(
      getChartLegend([entry('a', ' '), entry('b', 'b')], inMeters).items,
    ).toEqual([])
  })

  it('takes the symbol, marks and unit of a group from its marks', () => {
    const group = entry('group:Level', 'Level', {
      symbol: { type: 'group' },
      visibility: 'hidden',
      children: [entry('a'), entry('b')],
    })
    expect(getChartLegend([group], inMeters).items[0]).toMatchObject({
      symbol: line,
      markIds: ['a', 'b'],
      unit: 'm',
      hidden: true,
    })
    expect(getChartLegend([group], (id) => id).items[0].unit).toBe('')
  })
})

describe('splitName', () => {
  it.each([
    ['North Pier Forecast', 'North Pier', 'Forecast'],
    ['North Pier Forecast [1]', 'North Pier', 'Forecast [1]'],
    ['Level [2] · 28 Dec, 00:00', 'Level [2]', '· 28 Dec, 00:00'],
    ['Level · What-if 28 Dec, 00:00', 'Level', '· What-if 28 Dec, 00:00'],
    ['Level', 'Level', ''],
    ['Level [m]', 'Level [m]', ''],
    [`Level ${'x'.repeat(30)}`, `Level ${'x'.repeat(30)}`, ''],
  ])('keeps the end of %s', (name, start, end) => {
    expect(splitName(name)).toEqual({ start, end })
  })
})

describe('fitEntries', () => {
  const options = { moreWidth: 30, gap: 4, available: 200, maxRows: 1 }
  const count = (widths: number[], more = {}) =>
    fitEntries(widths, { ...options, ...more }).count

  it('shows all when they fit, without room for the button', () => {
    expect(count([98, 98])).toBe(2)
    expect(count([])).toBe(0)
    // As exact as the browser
    expect(count([98, 98.02])).toBe(1)
  })

  it('leaves room for the button when not all fit', () => {
    expect(count([98, 98, 98])).toBe(1)
    expect(count([80, 80, 80])).toBe(2)
    expect(count([98, 98], { alwaysMore: true })).toBe(1)
  })

  it('uses the rows there are', () => {
    expect(count(Array(10).fill(98), { maxRows: 3 })).toBe(5)
  })

  it('shortens a name longer than a row to show those after it', () => {
    expect(fitEntries([50, 900, 40, 50], { ...options, maxRows: 2 })).toEqual({
      count: 4,
      pinned: 0,
      maxWidth: 100,
    })
    // No more than needed
    expect(fitEntries([50, 900], { ...options, maxRows: 2 })).toEqual({
      count: 2,
      pinned: 0,
      maxWidth: 200,
    })
  })

  it('always shows one, next to the button', () => {
    expect(fitEntries([500, 500], options)).toEqual({
      count: 1,
      pinned: 0,
      maxWidth: 166,
    })
    expect(fitEntries([190, 190], options)).toEqual({
      count: 1,
      pinned: 0,
      maxWidth: 166,
    })
  })
})

describe('fitEntries with pinned entries', () => {
  const options = { moreWidth: 30, gap: 0, available: 200, maxRows: 1 }
  const fit = (widths: number[], pinned: number, more = {}) => {
    const result = fitEntries(widths, { ...options, pinned, ...more })
    return [result.count, result.pinned]
  }

  it('keeps them when the others do not all fit', () => {
    expect(fit([60, 60, 60, 60, 50], 1)).toEqual([2, 1])
    expect(fit(Array(40).fill(50), 1, { maxRows: 2 })).toEqual([6, 1])
    expect(fit([60, 60, 60, 40, 40], 2)).toEqual([1, 2])
  })

  it('has nothing to keep when all fit', () => {
    expect(fit([60, 60, 50], 1, { alwaysMore: true })).toEqual([3, 0])
  })

  it('shows one of the others before all of them', () => {
    expect(fit([60, 60, 80, 80], 2)).toEqual([1, 1])
    expect(fit([150, 60, 80], 1)).toEqual([1, 0])
    expect(fit([60, 60, 300], 1)).toEqual([2, 0])
  })

  it('does not show more than fit when there are no others', () => {
    expect(fit([80, 80, 80], 3)).toEqual([2, 0])
    expect(fit(Array(9).fill(80), 9, { maxRows: 2 })).toEqual([4, 0])
    expect(fit([80, 80], 2, { alwaysMore: true })).toEqual([2, 0])
  })

  it('shortens a long name beside them', () => {
    expect(fitEntries([900, 60, 50], { ...options, pinned: 1 })).toEqual({
      count: 1,
      pinned: 1,
      maxWidth: 100,
    })
  })
})

describe('fitWider', () => {
  const options = { gap: 4, available: 200, rows: 1 }

  it('has room for all in a row that is wide enough', () => {
    expect(fitWider([50, 50], [90, 90], options)).toEqual([true, true])
  })

  it('takes no other row: the first ones go first', () => {
    expect(fitWider([80, 80], [110, 110], options)).toEqual([true, false])
    expect(fitWider([80, 80], [150, 110], options)).toEqual([false, true])
  })

  it('leaves the room of the button', () => {
    const more = { ...options, moreWidth: 40 }
    expect(fitWider([50, 50], [100, 100], more)).toEqual([true, false])
  })

  it('uses the room at the end of each row', () => {
    const rows = { ...options, rows: 2 }
    expect(fitWider([150, 150], [200, 200], rows)).toEqual([true, true])
    expect(fitWider([150, 150], [201, 200], rows)).toEqual([false, true])
  })

  it('has nothing when they can already take more rows than there are', () => {
    expect(fitWider([150, 150], [160, 160], options)).toEqual([false, false])
  })

  it('leaves out what may not get wider', () => {
    expect(fitWider([50, 50], [undefined, 90], options)).toEqual([false, true])
  })
})

describe('shortenUnit', () => {
  it('cuts off a unit that is too long for the width of the chart', () => {
    expect(shortenUnit('m3/s', 0)).toBe('m3/s')
    expect(shortenUnit('kilograms per square metre', 240)).toBe('kilog…')
    expect(shortenUnit('kilograms per square metre', 358)).toBe('kilogra…')
    expect(shortenUnit('kilograms per square metre', 1200)).toBe(
      'kilograms per square metre',
    )
  })
})

describe('shortenAtWord', () => {
  const measure = (text: string) => text.length
  it('ends after a word', () => {
    expect(shortenAtWord('Discharge at a station', 15, measure)).toBe(
      'Discharge at a',
    )
    expect(shortenAtWord('Discharge at a station', 14, measure)).toBe(
      'Discharge at',
    )
  })

  it('has no words when not even one fits', () => {
    expect(shortenAtWord('Discharge at', 5, measure)).toBeUndefined()
  })
})
