import { describe, expect, it } from 'vite-plus/test'
import { pickMarks } from '@/components/ui/scroll-marks/marks'
import type { TableProblem } from './problems'
import {
  createTableSections,
  getSectionKinds,
  getSectionPriority,
  groupRunsOn,
  maxSections,
} from './tableSections'

const hour = 3_600_000
const day = 24 * hour

function timesOf(start: number, count: number, step = hour) {
  return Array.from({ length: count }, (_, index) => start + index * step)
}

function problem(
  kind: TableProblem['kind'],
  start: number,
  end: number,
  times: readonly number[],
  whole = false,
): TableProblem {
  return {
    kind,
    seriesId: 's1',
    column: 0,
    start,
    end,
    from: times[start],
    to: times[end],
    count: end - start + 1,
    whole,
  }
}

describe('the sections of the rows of a table', () => {
  it('has a section for each day in the time zone', () => {
    // 22:00 UTC on 9 January is 23:00 in Amsterdam
    const times = timesOf(Date.UTC(2025, 0, 9, 22), 30)
    const sections = createTableSections(times, [], {
      zone: 'Europe/Amsterdam',
    })

    expect(sections.map(({ key, first, last }) => [key, first, last])).toEqual([
      ['2025-01-09', 0, 0],
      ['2025-01-10', 1, 24],
      ['2025-01-11', 25, 29],
    ])
    expect(sections[1].time).toBe(times[1])
  })

  it('has other days in another time zone', () => {
    const times = timesOf(Date.UTC(2025, 0, 9, 22), 30)
    const sections = createTableSections(times, [], { zone: 'UTC' })

    expect(sections.map(({ key, first }) => [key, first])).toEqual([
      ['2025-01-09', 0],
      ['2025-01-10', 2],
      ['2025-01-11', 26],
    ])
  })

  it('has one day of 23 and one of 25 hours when the clock changes', () => {
    const zone = 'Europe/Amsterdam'
    // 30 March 2025 has 23 hours there, 26 October 25
    const spring = timesOf(Date.UTC(2025, 2, 29, 23), 23 + 24)
    const autumn = timesOf(Date.UTC(2025, 9, 25, 22), 25 + 24)

    expect(
      createTableSections(spring, [], { zone }).map(({ key, first, last }) => [
        key,
        last - first + 1,
      ]),
    ).toEqual([
      ['2025-03-30', 23],
      ['2025-03-31', 24],
    ])
    expect(
      createTableSections(autumn, [], { zone }).map(({ key, first, last }) => [
        key,
        last - first + 1,
      ]),
    ).toEqual([
      ['2025-10-26', 25],
      ['2025-10-27', 24],
    ])
  })

  it('takes months for more days than fit, and years for more months', () => {
    const start = Date.UTC(2020, 0, 1, 12)
    const days = createTableSections(timesOf(start, maxSections, day), [], {
      zone: 'UTC',
    })
    const months = createTableSections(timesOf(start, 366, day), [], {
      zone: 'UTC',
    })
    const years = createTableSections(timesOf(start, 6 * 366, day), [], {
      zone: 'UTC',
    })

    expect(days).toHaveLength(maxSections)
    expect(days[0].unit).toBe('day')
    expect(months.map(({ key }) => key)).toEqual([
      '2020-01',
      '2020-02',
      '2020-03',
      '2020-04',
      '2020-05',
      '2020-06',
      '2020-07',
      '2020-08',
      '2020-09',
      '2020-10',
      '2020-11',
      '2020-12',
    ])
    expect(years.map(({ key }) => key)).toEqual([
      '2020',
      '2021',
      '2022',
      '2023',
      '2024',
      '2025',
      '2026',
    ])
  })

  it('counts a problem for the day it starts, and names it on later days', () => {
    const times = timesOf(Date.UTC(2025, 0, 10), 96)
    const problems = [
      problem('unreliable', 20, 60, times),
      problem('gap', 30, 31, times),
      problem('gap', 40, 40, times),
      problem('unsaved', 90, 90, times),
    ]
    const sections = createTableSections(times, problems, { zone: 'UTC' })

    expect(sections.map(({ counts }) => counts)).toEqual([
      { unreliable: 1 },
      { gap: 2 },
      {},
      { unsaved: 1 },
    ])
    expect(sections.map(({ runsOn }) => runsOn)).toEqual([
      [],
      [{ kind: 'unreliable', until: times[60] }],
      [{ kind: 'unreliable', until: times[60] }],
      [],
    ])
    expect(getSectionKinds(sections[1])).toEqual(['gap'])
  })

  it('counts a problem for the day it is shown first, latest on top', () => {
    const times = timesOf(Date.UTC(2025, 0, 10), 96)
    const sections = createTableSections(
      times,
      [problem('unreliable', 20, 60, times)],
      { zone: 'UTC', descending: true },
    )

    expect(sections.map(({ counts }) => counts)).toEqual([
      {},
      {},
      { unreliable: 1 },
      {},
    ])
    // Down the table it goes back to its first value
    expect(sections.map(({ runsOn }) => runsOn)).toEqual([
      [{ kind: 'unreliable', until: times[20] }],
      [{ kind: 'unreliable', until: times[20] }],
      [],
      [],
    ])
  })

  it('does not mark the days of a series that is flagged as a whole', () => {
    const times = timesOf(Date.UTC(2025, 0, 10), 72)
    const sections = createTableSections(
      times,
      [problem('unreliable', 0, 71, times, true)],
      { zone: 'UTC' },
    )

    expect(sections.every(({ counts }) => !Object.keys(counts).length)).toBe(
      true,
    )
    expect(sections.every(({ runsOn }) => runsOn.length === 0)).toBe(true)
  })

  it('has no sections without rows', () => {
    expect(createTableSections([], [])).toEqual([])
  })
})

describe('the sections that keep their mark when not all fit', () => {
  it('has a change that is not saved before a problem, and both before a plain day', () => {
    // 5 January 2025 is a Sunday
    const times = timesOf(Date.UTC(2025, 0, 5), 20 * 24)
    const problems = [
      problem('gap', 3 * 24 + 2, 3 * 24 + 2, times),
      problem('doubtful', 9 * 24, 9 * 24 + 1, times),
      problem('unsaved', 12 * 24 + 5, 12 * 24 + 5, times),
    ]
    const sections = createTableSections(times, problems, { zone: 'UTC' })
    const marks = sections.map((section) => ({
      id: section.key,
      index: section.first,
      label: section.key,
      priority: getSectionPriority(section),
    }))

    expect(pickMarks(marks, 1).map(({ id }) => id)).toEqual(['2025-01-17'])
    expect(pickMarks(marks, 3).map(({ id }) => id)).toEqual([
      '2025-01-08',
      '2025-01-14',
      '2025-01-17',
    ])
    // Then the Mondays
    expect(pickMarks(marks, 5).map(({ id }) => id)).toEqual([
      '2025-01-06',
      '2025-01-08',
      '2025-01-13',
      '2025-01-14',
      '2025-01-17',
    ])
  })
})

describe('runs that go on in a section', () => {
  it('counts the runs of a kind together, with the one that goes on furthest', () => {
    const runsOn = [
      ...Array.from({ length: 39 }, (_, index) => ({
        kind: 'unreliable' as const,
        until: 10 * day + index * hour,
      })),
      { kind: 'gap' as const, until: 3 * day },
    ]

    expect(groupRunsOn(runsOn, false)).toEqual([
      { kind: 'gap', count: 1, until: 3 * day },
      { kind: 'unreliable', count: 39, until: 10 * day + 38 * hour },
    ])
  })

  it('has the earliest start when the latest row is on top', () => {
    const runsOn = [
      { kind: 'doubtful' as const, until: 5 * day },
      { kind: 'doubtful' as const, until: 2 * day },
    ]

    expect(groupRunsOn(runsOn, true)).toEqual([
      { kind: 'doubtful', count: 2, until: 2 * day },
    ])
  })
})
