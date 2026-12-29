import { describe, expect, it } from 'vite-plus/test'
import type { RunValues } from './runComparison'
import { compareManyRuns } from './runsComparison'

const HOUR = 3_600_000
const start = Date.UTC(2026, 11, 25)
const at = (hour: number) => start + hour * HOUR

/** A value for each hour from its T0 */
const run = (t0: number, values: (number | null)[]): RunValues => ({
  t0: new Date(at(t0)),
  step: HOUR,
  data: values.map((y, index) => ({
    x: new Date(at(t0 + index)),
    y,
    flag: '0',
  })),
})
const level = (value: number) => ({ value, names: [] })

describe('compareManyRuns', () => {
  it('compares each run with the first, in the time that all of them have', () => {
    const result = compareManyRuns({
      runs: [
        run(2, [1, 5, 2, 1, 1]),
        run(1, [9, 1, 1, 4, 1, 1]),
        run(0, [1, 1, 1, 7, 1, 1]),
      ],
      levels: [level(3), level(8)],
    })!
    // The third one ends at 5, and the first one starts at 2
    expect([result.start, result.end]).toEqual([at(2), at(5)])
    expect(result.runs.map(({ maximum }) => maximum?.max)).toEqual([5, 4, 7])
    expect(result.runs.map(({ difference }) => difference)).toEqual([
      undefined,
      { value: -1, time: HOUR },
      { value: 2, time: 0 },
    ])
    // The 9 of the second run is before that time
    expect(result.levels).toEqual([level(3)])
    expect(result.lowLevels).toEqual([level(8)])
    expect(result.isBelowLowLevels).toBe(true)
    expect(result.runs.map(({ passages }) => passages)).toEqual([
      [{ type: 'from', time: at(3) }],
      [{ type: 'from', time: at(4) }],
      [{ type: 'from', time: at(3) }],
    ])
  })

  it('names a run that is still rising at its end, and does not compare it', () => {
    const result = compareManyRuns({
      runs: [
        run(0, [1, 5, 2, 1, 1]),
        run(0, [1, 2, 3]),
        run(0, [1, 1, 4, 1, 1]),
      ],
      levels: [level(3)],
    })!
    // It does not make the time of the others shorter
    expect(result.end).toBe(at(4))
    expect(result.runs[1]).toEqual({
      type: 'rising',
      maximum: { max: 3, maxTime: at(2), hasGaps: false, isRising: true },
      passages: [{ type: 'notAbove' }],
    })
    expect(result.runs[2].difference).toEqual({ value: -1, time: HOUR })
  })

  it('has the levels that runs that are still rising pass', () => {
    const rising = (last: number) => run(0, [1, 5, last])
    const levels = [level(3), level(8), level(20)]
    const all = compareManyRuns({
      runs: [rising(10), rising(9), rising(8)],
      levels,
    })!
    expect(all.levels).toEqual([level(3), level(8)])
    expect(all.runs.map(({ passages }) => passages[1].type)).toEqual([
      'from',
      'from',
      'notAbove',
    ])
    expect(all.lowLevels).toEqual([level(20)])
    // The runs can still get there
    expect(all.isBelowLowLevels).toBe(false)

    const first = compareManyRuns({
      runs: [rising(10), run(0, [1, 2, 1]), run(0, [1, 2, 1])],
      levels,
    })!
    expect(first.levels).toEqual([level(3), level(8)])
    expect(first.runs.map(({ passages }) => passages[1].type)).toEqual([
      'from',
      'below',
      'below',
    ])
  })

  it('has the levels that a rising run passes after the shared time', () => {
    const result = compareManyRuns({
      runs: [run(0, [1, 2, 1]), run(0, [1, 2, 1]), run(0, [1, 1, 1, 1, 10])],
      levels: [level(8)],
    })!
    expect(result.runs[2].passages).toEqual([{ type: 'later', time: at(4) }])
    expect(result.levels).toEqual([level(8)])
  })

  it('does not say that all runs stay below a level when one is unknown', () => {
    const result = compareManyRuns({
      runs: [run(0, [1, 2, 1]), run(0, [1, 2, 1]), run(0, [])],
      levels: [level(8)],
    })!
    expect(result.lowLevels).toEqual([level(8)])
    expect(result.isBelowLowLevels).toBe(false)
  })

  it('compares nothing with a first run that is still rising', () => {
    const result = compareManyRuns({
      runs: [run(0, [1, 2, 3]), run(0, [1, 5, 1]), run(0, [1, 4, 1])],
      levels: [],
    })!
    expect(result.runs.map(({ type }) => type)).toEqual([
      'rising',
      'compared',
      'compared',
    ])
    expect(result.runs.every(({ difference }) => !difference)).toBe(true)
  })

  it('says no difference for a maximum that is not the one of the run', () => {
    const result = compareManyRuns({
      runs: [
        run(0, [1, 5, 1, 1, 1]),
        run(0, [1, 4, 1, 8, 1]),
        run(0, [1, 3, 1]),
      ],
      levels: [],
    })!
    expect(result.runs[1].difference).toBeUndefined()
    expect(result.runs[1].maximum?.later).toEqual({ max: 8, maxTime: at(3) })
    expect(result.runs[2].difference).toEqual({ value: -2, time: 0 })
  })

  it('keeps a run without values, as long as two have them', () => {
    const [first, second, empty] = [
      run(0, [1, 5, 1]),
      run(0, [1, 4, 1]),
      run(0, []),
    ]
    const result = compareManyRuns({
      runs: [first, second, empty],
      levels: [],
    })!
    expect(result.runs[2]).toEqual({ type: 'noValues', passages: [] })
    expect(result.runs[1].difference).toEqual({ value: -1, time: 0 })
    expect(
      compareManyRuns({ runs: [first, empty, empty], levels: [] }),
    ).toBeUndefined()
  })

  it('compares nothing without a time that all runs have', () => {
    expect(
      compareManyRuns({
        runs: [run(5, [2, 1]), run(0, [2, 1]), run(0, [2, 1])],
        levels: [],
      }),
    ).toBeUndefined()
  })
})
