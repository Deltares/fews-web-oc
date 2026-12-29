import { describe, expect, it } from 'vite-plus/test'
import { compareRuns, getUniqueLevels, type RunValues } from './runComparison'

const HOUR = 3_600_000
const start = Date.UTC(2026, 11, 25)
const at = (hour: number) => start + hour * HOUR

/** A value for each hour from `first` */
const run = (
  t0: number,
  values: (number | null)[],
  { first = t0, every = 1 } = {},
): RunValues => ({
  t0: new Date(at(t0)),
  step: HOUR,
  data: values.map((y, index) => ({
    x: new Date(at(first + index * every)),
    y,
    flag: '0',
  })),
})
const levels = (...values: number[]) =>
  values.map((value) => ({ value, names: [] }))

describe('compareRuns', () => {
  it('compares only the time that the forecasts of both runs have', () => {
    const result = compareRuns({
      // Its values before T0 are higher than any other
      current: run(12, [99, 99, 1, 5, 2, 9], { first: 10 }),
      previous: run(0, [...new Array<number>(12).fill(50), 1, 2, 4, 1]),
      levels: levels(3),
    })!
    expect([result.start, result.end]).toEqual([at(12), at(15)])
    expect(result.current).toMatchObject({ max: 9, maxTime: at(15) })
    expect(result.previous).toMatchObject({ max: 4, maxTime: at(14) })
    expect(result.levels).toEqual([
      {
        levels: levels(3),
        current: { type: 'from', time: at(13) },
        previous: { type: 'from', time: at(14) },
        difference: -HOUR,
      },
    ])
  })

  it('gives the difference of the maxima with the decimals of the values', () => {
    const { difference } = compareRuns({
      current: run(0, [1, 0.3, 1.3, 1]),
      previous: run(0, [1, 1.1, 1, 1]),
      levels: [],
    })!
    expect(difference).toEqual({ value: 0.2, time: HOUR })
  })

  it('does not compare the maximum of a run that ends while it rises', () => {
    const result = compareRuns({
      current: run(0, [1, 2, 3, 8, 4]),
      previous: run(0, [1, 2, 3]),
      levels: [],
      periodEnd: new Date(at(4)),
    })!
    expect(result.previous).toMatchObject({ isRising: true, endsAt: at(2) })
    expect(result.current).toMatchObject({
      isRising: false,
      later: { max: 8, maxTime: at(3) },
    })
    expect(result.current.endsAt).toBeUndefined()
    expect(result.difference).toBeUndefined()
  })

  it('says nothing about the end of a run that the period cuts off', () => {
    const { previous } = compareRuns({
      current: run(0, [1, 2, 3]),
      previous: run(0, [1, 2, 3]),
      levels: [],
      periodEnd: new Date(at(2.5)),
    })!
    expect(previous.isRising).toBe(true)
    expect(previous.endsAt).toBeUndefined()
  })

  it('does not compare a run that is as high as its maximum at its end', () => {
    for (const values of [
      [230, 239, 239],
      [230, 239, 239, 239],
      [239, 230, 239],
    ]) {
      const result = compareRuns({
        current: run(0, [1, 250, 1, 1]),
        previous: run(0, values),
        levels: [],
      })!
      expect(result.previous).toMatchObject({
        isRising: true,
        flatUntil: at(values.length - 1),
      })
      expect(result.difference).toBeUndefined()
    }
  })

  it('compares a run that is the same all the time, or falls at its end', () => {
    for (const values of [
      [2, 2, 2],
      [1, 2, 2, 1],
    ]) {
      const result = compareRuns({
        current: run(0, [1, 3, 1, 1]),
        previous: run(0, values),
        levels: [],
      })!
      expect(result.previous.isRising).toBe(false)
      expect(result.previous.flatUntil).toBeUndefined()
      expect(result.difference?.value).toBe(1)
    }
  })

  it('knows that a run rose before the shared time', () => {
    const result = compareRuns({
      current: run(2, [3, 4, 1]),
      previous: run(0, [1, 1, 1, 2, 2], { first: 0 }),
      levels: [],
    })!
    expect(result.previous.isRising).toBe(true)
    const later = compareRuns({
      // Its first value is after that of the other one
      current: { ...run(0, [3, 4, 1], { first: 2 }), t0: new Date(at(0)) },
      previous: run(0, [1, 2, 2, 2, 2]),
      levels: [],
    })!
    expect(later.start).toBe(at(2))
    expect(later.previous.isRising).toBe(true)
  })

  it('gives no differences when values are missing', () => {
    const result = compareRuns({
      current: run(0, [1, null, 5, 1]),
      previous: run(0, [1, 1, 1, 5]),
      levels: levels(3, 7),
    })!
    expect(result.current.hasGaps).toBe(true)
    expect(result.difference).toBeUndefined()
    expect(result.levels[0].difference).toBeUndefined()
    expect(result.levels[1]).toMatchObject({
      current: { type: 'notAbove' },
      previous: { type: 'below' },
    })
  })

  describe('values that are missing at the edge of the shared time', () => {
    it.each([
      ['below the level after them', [2, 1], { type: 'notAbove' }],
      ['above the level after them', [9, 1], { type: 'later', time: at(5) }],
    ])('at its end, %s', (_, after, passage) => {
      const result = compareRuns({
        current: run(0, [1, 2, null, null, null, ...after]),
        previous: run(0, [1, 2, 3, 2]),
        levels: levels(4),
      })!
      expect([result.start, result.end]).toEqual([at(0), at(3)])
      expect(result.current.hasGaps).toBe(true)
      expect(result.previous.hasGaps).toBe(false)
      expect(result.difference).toBeUndefined()
      expect(result.levels[0].current).toEqual(passage)
      expect(result.levels[0].previous).toEqual({ type: 'below' })
    })

    it('at its start', () => {
      const result = compareRuns({
        current: run(2, [null, null, 1, 5, 1]),
        previous: run(0, [1, 1, 1, 1, null, null, 6, 1]),
        levels: levels(4, 8),
      })!
      expect([result.start, result.end]).toEqual([at(4), at(6)])
      expect(result.previous.hasGaps).toBe(true)
      expect(result.difference).toBeUndefined()
      // Not "already at the start", as it was not above before the gap
      expect(result.levels[0]).toMatchObject({
        current: { type: 'from', time: at(5) },
        previous: { type: 'from', time: at(6) },
      })
      expect(result.levels[0].difference).toBeUndefined()
      expect(result.levels[1].previous).toEqual({ type: 'notAbove' })
    })

    it('at its start, for a run that was above before and after them', () => {
      const { levels: result } = compareRuns({
        current: run(2, [null, null, 1, 5, 1]),
        previous: run(0, [1, 1, 1, 6, null, 6, 1]),
        levels: levels(4),
      })!
      expect(result[0].previous).toEqual({ type: 'fromStart' })
    })

    it('as steps that the series does not have at all', () => {
      const current = run(0, [1, 2, null, null, null, 2, 1])
      const result = compareRuns({
        current: { ...current, data: current.data.filter(({ y }) => y) },
        previous: run(0, [1, 2, 3, 2]),
        levels: [],
      })!
      expect(result.imprecision).toBe(3 * HOUR)
      expect(result.difference).toBeUndefined()
    })

    it('but not for a value outside it', () => {
      const result = compareRuns({
        current: run(0, [1, 2, 1, null, 1]),
        previous: run(0, [1, 1, 2]),
        levels: [],
      })!
      expect(result.current.hasGaps).toBe(false)
    })
  })

  it('gives no difference when a run was higher before the shared time', () => {
    const result = compareRuns({
      current: run(2, [null, null, 1, 5, 1]),
      previous: run(0, [1, 1, 1, 6, 1, 1, 5, 1]),
      levels: levels(4),
    })!
    expect(result.start).toBe(at(4))
    expect(result.difference).toBeUndefined()
    expect(result.levels[0]).toMatchObject({
      current: { type: 'from', time: at(5) },
      previous: { type: 'from', time: at(6) },
    })
    expect(result.levels[0].difference).toBeUndefined()
  })

  it('has no gaps when the runs have other time steps', () => {
    const current = run(2, [1, 1, 5, 1, 1, 1, 1])
    const previous = {
      ...run(0, [1, 1, 6, 1, 1], { every: 3 }),
      step: 3 * HOUR,
    }
    const result = compareRuns({ current, previous, levels: levels(4) })!
    // The previous run has no value at the end, but none is missing either
    expect([result.start, result.end]).toEqual([at(3), at(8)])
    expect(result.current.hasGaps).toBe(false)
    expect(result.previous.hasGaps).toBe(false)
    expect(result.imprecision).toBeUndefined()
    expect(result.difference).toEqual({ value: -1, time: -2 * HOUR })
    expect(result.levels[0].difference).toBe(-2 * HOUR)
  })

  it('gives no difference smaller than the time steps that are left out', () => {
    const compare = (previous: number[]) =>
      compareRuns({
        current: run(0, [1, 5, 1, 1, 1], { every: 3 }),
        previous: run(0, previous, { every: 3 }),
        levels: levels(3),
      })!
    expect(compare([1, 1, 5, 1, 1])).toMatchObject({ imprecision: 2 * HOUR })
    expect(compare([1, 1, 5, 1, 1]).levels[0].difference).toBe(-3 * HOUR)
    expect(compare([1, 1, 5, 1, 1]).difference).toBeUndefined()
  })

  it('merges the levels that neither run is above', () => {
    const { levels: result } = compareRuns({
      current: run(0, [4, 1]),
      previous: run(0, [1, 1]),
      levels: levels(2, 5, 6),
    })!
    expect(result).toHaveLength(2)
    expect(result[0].current.type).toBe('fromStart')
    expect(result[1].levels.map(({ value }) => value)).toEqual([5, 6])
  })

  it('says which level a run only passes after the shared time', () => {
    const { levels: result } = compareRuns({
      current: run(0, [1, 1, 1, 5, 9]),
      previous: run(0, [1, 2, 1]),
      levels: levels(4, 8, 20),
    })!
    expect(result.map(({ current }) => current)).toEqual([
      { type: 'later', time: at(3) },
      { type: 'later', time: at(4) },
      { type: 'below' },
    ])
    expect(result[0].previous).toEqual({ type: 'below' })
  })

  it.each([
    ['this run', [1, 2, 3, 9], [1, 2, 1]],
    ['the previous run', [1, 4, 1], [1, 2, 3, 9]],
  ])(
    'gives no difference when %s still rises at the shared end',
    (_, current, previous) => {
      const result = compareRuns({
        current: run(0, current),
        previous: run(0, previous),
        levels: [],
      })!
      expect(result.end).toBe(at(2))
      expect(result.difference).toBeUndefined()
    },
  )

  it('gives a difference when the peak of a run is at the shared end', () => {
    const { difference } = compareRuns({
      current: run(0, [1, 5, 1]),
      previous: run(0, [1, 2, 3, 2]),
      levels: [],
    })!
    expect(difference).toEqual({ value: 2, time: -HOUR })
  })

  it('has no result without a shared time', () => {
    const current = run(12, [1, 2])
    expect(
      compareRuns({ current, previous: run(0, [1, 2]), levels: [] }),
    ).toBeUndefined()
    expect(
      compareRuns({ current, previous: run(0, []), levels: [] }),
    ).toBeUndefined()
  })
})

describe('getUniqueLevels', () => {
  it('has one for each value, from low to high', () => {
    expect(
      getUniqueLevels([
        { value: 5, name: 'High' },
        { value: 3, name: '' },
        { value: 5.000001, name: 'Alarm' },
        { value: Number.NaN, name: 'None' },
      ]),
    ).toEqual([
      { value: 3, names: [] },
      { value: 5, names: ['High', 'Alarm'] },
    ])
  })
})
