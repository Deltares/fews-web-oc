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

  it('has no T0 of a run without forecast values', () => {
    const second = run(8, [1, 5, 1, 1, 1, 1])
    const third = run(4, [1, 1, 1, 1, 1, 4, 1, 1, 1, 1])
    for (const first of [
      // Failed or loading, and of a zoom to the time before its T0
      run(10, []),
      { ...run(6, [9, 9, 9, 9, 9]), t0: new Date(at(30)) },
    ]) {
      const result = compareManyRuns({
        runs: [first, second, third],
        levels: [level(3)],
      })!
      expect(result.runs.map(({ type }) => type)).toEqual([
        'noValues',
        'compared',
        'compared',
      ])
      expect([result.start, result.end]).toEqual([at(8), at(13)])
      expect(result.runs[1].maximum).toMatchObject({ max: 5, maxTime: at(9) })
      expect(result.levels).toEqual([level(3)])
      expect(result.lowLevels).toEqual([])
    }
  })

  it('does not compare a run that is as high as its maximum at its end', () => {
    const result = compareManyRuns({
      runs: [
        run(0, [230, 250, 230, 230]),
        run(0, [230, 239, 239]),
        run(0, [230, 230, 230, 230]),
      ],
      levels: [level(240)],
    })!
    expect(result.runs.map(({ type }) => type)).toEqual([
      'compared',
      'rising',
      'compared',
    ])
    expect(result.runs[1].maximum).toMatchObject({
      max: 239,
      maxTime: at(1),
      flatUntil: at(2),
    })
    expect(result.runs[1].difference).toBeUndefined()
    // One that is the same all the time is compared
    expect(result.runs[2].difference?.value).toBe(-20)
  })

  it('has the time of all values when no two runs can be compared', () => {
    const levels = [level(3)]
    const all = compareManyRuns({
      runs: [run(0, [1, 2, 3]), run(1, [1, 2, 3, 5]), run(0, [1, 2])],
      levels,
    })!
    expect([all.start, all.end]).toEqual([at(1), at(4)])
    // That is in this time, and not after it
    expect(all.runs[1].passages).toEqual([{ type: 'from', time: at(4) }])
    const one = compareManyRuns({
      runs: [run(0, [1, 4, 1]), run(0, [1, 2, 3, 4, 5]), run(0, [1, 2, 3, 4])],
      levels,
    })!
    expect([one.start, one.end]).toEqual([at(0), at(4)])
    expect(one.runs[1].passages).toEqual([{ type: 'from', time: at(3) }])
  })

  describe('a rising run without a value at the start', () => {
    const levels = [level(3)]
    const every = (
      hours: number,
      first: number,
      values: number[],
    ): RunValues => ({
      t0: new Date(at(0)),
      step: hours * HOUR,
      data: values.map((y, index) => ({
        x: new Date(at(first + index * hours)),
        y,
        flag: '0',
      })),
    })
    const hourly = run(0, [1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1])

    it('does not say that it is above a level at the start', () => {
      const result = compareManyRuns({
        runs: [hourly, hourly, every(6, 6, [5, 6])],
        levels,
      })!
      expect(result.start).toBe(at(0))
      expect(result.runs[2].passages).toEqual([
        { type: 'fromFirst', time: at(6) },
      ])
    })

    it('says that values are missing before its first one', () => {
      const result = compareManyRuns({
        runs: [hourly, hourly, run(0, [null, null, 5, 6])],
        levels,
      })!
      expect(result.runs[2].passages).toEqual([
        { type: 'fromFirst', time: at(2) },
      ])
      expect(result.runs[2].maximum?.hasGaps).toBe(true)
    })

    it('has the start of all runs when all of them rise', () => {
      const early = run(0, [4, 5, 6, 7, 8])
      const result = compareManyRuns({
        runs: [
          early,
          every(1, 3, [5, 6]),
          every(1, 3, [2, 6]),
          run(0, [null, 5, 6]),
        ],
        levels,
      })!
      expect([result.start, result.end]).toEqual([at(0), at(4)])
      expect(result.runs.map(({ passages }) => passages[0])).toEqual([
        { type: 'fromStart' },
        { type: 'fromFirst', time: at(3) },
        { type: 'from', time: at(4) },
        { type: 'fromFirst', time: at(1) },
      ])
      expect(result.runs.map(({ maximum }) => maximum?.hasGaps)).toEqual([
        false,
        false,
        false,
        true,
      ])
    })

    it('has the levels of one with all values outside the shared time', () => {
      const short = run(4, [1, 2, 1])
      const other = every(1, 3, [1, 1, 2, 1])
      const get = (rising: RunValues) =>
        compareManyRuns({
          runs: [short, other, rising],
          levels: [level(3), level(20)],
        })!
      const after = get(every(1, 8, [9, 10]))
      expect([after.start, after.end]).toEqual([at(4), at(6)])
      expect(after.runs[2]).toMatchObject({
        type: 'rising',
        maximum: { max: 10, maxTime: at(9) },
        passages: [{ type: 'fromFirst', time: at(8) }],
      })
      // So the text does not say that no value is above it
      expect(after.levels).toEqual([level(3)])
      expect(after.lowLevels).toEqual([level(20)])

      const crossing = get(every(1, 8, [2, 10]))
      expect(crossing.runs[2].passages).toEqual([{ type: 'from', time: at(9) }])

      const late = { t0: new Date(at(5)), step: HOUR }
      const before = compareManyRuns({
        runs: [
          { ...late, data: every(1, 8, [1, 2, 1]).data },
          { ...late, data: every(1, 8, [1, 2, 1]).data },
          { ...late, data: every(1, 5, [9, 10]).data },
        ],
        levels,
      })!
      expect(before.start).toBe(at(8))
      expect(before.runs[2].passages).toEqual([
        { type: 'fromFirst', time: at(5) },
      ])
    })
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
