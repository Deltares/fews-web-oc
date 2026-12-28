import { describe, expect, it } from 'vite-plus/test'
import {
  crossingNodeTree,
  extraCrossings,
  groupByLocation,
  highestCrossings,
  nodeThresholdsKind,
  peakDistance,
} from './overview'
import {
  toNodeCrossingCounts,
  toNodeThresholds,
  uniqueCrossings,
  type Crossing,
} from './model'

const now = Date.parse('2026-01-10T12:00:00Z')

function crossing(
  locationId: string,
  severity: number,
  maxValueTime?: string,
  parameterId = 'H',
) {
  return {
    locationId,
    severity,
    maxValueTime,
    parameterId,
  } as Crossing
}

describe('nodeThresholdsKind', () => {
  it('is nothing only for a node with locations that FEWS leaves out', () => {
    expect(nodeThresholdsKind(undefined, true)).toBe('nothing')
    expect(nodeThresholdsKind(undefined, false)).toBe('noLevels')
  })

  it('has no levels for a node that only has a count', () => {
    const count = toNodeThresholds(
      { id: 'group', filterLocationsCount: 23 },
      String,
    )
    expect(nodeThresholdsKind(count, true)).toBe('noLevels')
    expect(
      nodeThresholdsKind(
        toNodeThresholds({ id: 'a', levelThresholdCrossings: [] }, String),
        false,
      ),
    ).toBe('levels')
  })
})

it('converts the response of FEWS to the model of the app', () => {
  const raw = {
    locationId: 'a',
    parameterId: 'H',
    warningLevelId: 'high',
    severity: 2,
    icon: '',
    color: '#f00',
    maxValue: 2,
    maxValueTime: '2026-01-10T12:00:00Z',
    firstValue: 1,
    firstValueTime: '2026-01-09T12:00:00Z',
    lastValue: 1,
    lastValueTime: '2026-01-11T12:00:00Z',
  }
  const node = toNodeThresholds(
    {
      id: 'node',
      filterLocationsCount: 1,
      levelThresholdWarningLevels: [
        { id: 'high', name: 'High', severity: 2, icon: 'high.png' },
      ],
      // Equal in all fields, then one that only differs in a field the app
      // does not use
      levelThresholdCrossings: [raw, { ...raw }, { ...raw, lastValue: 3 }],
    },
    (resource) => `icons/${resource}`,
  )
  expect(node.crossings).toHaveLength(2)
  expect(node.crossings[0]).toEqual({
    locationId: 'a',
    parameterId: 'H',
    levelId: 'high',
    levelName: 'High',
    severity: 2,
    icon: 'icons/high.png',
    iconName: 'high.png',
    color: '#f00',
    maxValue: 2,
    maxValueTime: '2026-01-10T12:00:00Z',
  })
  expect(
    toNodeCrossingCounts([{ id: 'node', filterLocationsCount: -2 }]),
  ).toEqual([{ id: 'node', count: -2, icon: undefined }])
})

it('removes only the crossings that are equal in all fields', () => {
  const a = { locationId: 'a', maxValue: 1 }
  expect(
    uniqueCrossings([
      a,
      { maxValue: 1, locationId: 'a' },
      { locationId: 'a', maxValue: 2 },
    ]),
  ).toEqual([a, { locationId: 'a', maxValue: 2 }])
})

it('orders by level, then peaks ahead soonest first, then passed latest first', () => {
  const groups = groupByLocation(
    [
      crossing('passed-long', 1, '2026-01-08T00:00:00Z'),
      crossing('ahead-late', 1, '2026-01-12T00:00:00Z'),
      crossing('no-time', 1),
      crossing('passed-short', 1, '2026-01-10T11:00:00Z'),
      crossing('ahead-soon', 1, '2026-01-10T13:00:00Z'),
      crossing('high', 2, '2026-01-01T00:00:00Z'),
    ],
    now,
  )
  expect(groups.map((group) => group[0].locationId)).toEqual([
    'high',
    'ahead-soon',
    'ahead-late',
    'passed-short',
    'passed-long',
    'no-time',
  ])
})

it('counts a location once, at its highest level and never at severity 0', () => {
  const highest = highestCrossings([
    crossing('a', 1),
    crossing('a', 3),
    crossing('b', 0),
    crossing('c', 1),
  ])
  expect(highest.map((c) => [c.locationId, c.severity])).toEqual([
    ['a', 3],
    ['c', 1],
  ])
})

it('says in what a location has more than one crossing', () => {
  expect(extraCrossings([crossing('a', 1)])).toBeUndefined()
  expect(
    extraCrossings([
      crossing('a', 2),
      crossing('a', 1, undefined, 'Q'),
      crossing('a', 1),
    ]),
  ).toEqual({ kind: 'parameter', count: 1 })
  expect(extraCrossings([crossing('a', 2), crossing('a', 1)])).toEqual({
    kind: 'crossing',
    count: 1,
  })
})

it('gives the distance to the peak in its largest whole unit', () => {
  expect(peakDistance('2026-01-18T13:00:00Z', now)).toEqual({
    ahead: true,
    value: 8,
    unit: 'd',
  })
  expect(peakDistance('2026-01-10T10:30:00Z', now)).toEqual({
    ahead: false,
    value: 1,
    unit: 'h',
  })
  expect(peakDistance('2026-01-10T12:05:00Z', now)).toEqual({
    ahead: true,
    value: 5,
    unit: 'min',
  })
  expect(peakDistance(undefined, now)).toBeUndefined()
})

it('keeps the part of the menu with crossings, without dead links', () => {
  const to = { name: 'TopologyDisplay' }
  const tree = crossingNodeTree(
    [
      {
        id: 'group',
        name: 'Group',
        to,
        children: [
          { id: 'leaf', name: 'Leaf', to },
          { id: 'quiet', name: 'Quiet', to },
        ],
      },
      { id: 'external', name: 'External', href: 'https://example.test' },
    ],
    new Map([
      ['leaf', 2],
      ['external', 1],
      ['hidden', 4],
    ]),
    (id) => id !== 'group',
  )
  expect(tree.unlisted).toBe(1)
  expect(tree.nodes).toMatchObject([
    {
      value: 'group',
      count: undefined,
      opens: false,
      children: [{ value: 'leaf', count: 2, opens: true }],
    },
    { value: 'external', count: 1, opens: false },
  ])
})
