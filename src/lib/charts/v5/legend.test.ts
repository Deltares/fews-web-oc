import { describe, expect, it } from 'vitest'
import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import { countFittingEntries, getChartLegend, splitName } from './legend'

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

describe('countFittingEntries', () => {
  const options = { moreWidth: 30, gap: 4, available: 200, maxRows: 1 }

  it('shows all when they fit, without room for the button', () => {
    expect(countFittingEntries([98, 98], options)).toBe(2)
    expect(countFittingEntries([], options)).toBe(0)
  })

  it('leaves room for the button when not all fit', () => {
    expect(countFittingEntries([98, 98, 98], options)).toBe(1)
    expect(countFittingEntries([80, 80, 80], options)).toBe(2)
    expect(
      countFittingEntries([98, 98], { ...options, alwaysMore: true }),
    ).toBe(1)
  })

  it('uses the rows there are', () => {
    expect(countFittingEntries(Array(10).fill(98), options)).toBe(1)
    expect(
      countFittingEntries(Array(10).fill(98), { ...options, maxRows: 3 }),
    ).toBe(5)
  })

  it('always shows one', () => {
    expect(countFittingEntries([500, 500], options)).toBe(1)
  })
})
