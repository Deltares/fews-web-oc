import { describe, expect, it } from 'vitest'
import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import { fitEntries, getChartLegend, shortenAtWord, splitName } from './legend'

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
      maxWidth: 100,
    })
    // No more than needed
    expect(fitEntries([50, 900], { ...options, maxRows: 2 })).toEqual({
      count: 2,
      maxWidth: 200,
    })
  })

  it('always shows one, next to the button', () => {
    expect(fitEntries([500, 500], options)).toEqual({ count: 1, maxWidth: 166 })
    expect(fitEntries([190, 190], options)).toEqual({ count: 1, maxWidth: 166 })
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
