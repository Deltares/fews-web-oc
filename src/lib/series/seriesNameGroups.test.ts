import { describe, expect, it } from 'vite-plus/test'
import { formatNameWithUnit, groupSeriesNames } from './seriesNameGroups'

const shortNames = (result: ReturnType<typeof groupSeriesNames>) =>
  result.names.map((name) => name.shortName)
const labels = (result: ReturnType<typeof groupSeriesNames>) =>
  result.groups.map((group) => group.label)

describe('formatNameWithUnit', () => {
  it('adds the unit in brackets', () => {
    expect(formatNameWithUnit('Water level', 'm')).toBe('Water level [m]')
    expect(formatNameWithUnit(' Water level ', ' m ')).toBe('Water level [m]')
  })

  it('leaves the name alone without a unit or when it has the unit', () => {
    expect(formatNameWithUnit('Water level')).toBe('Water level')
    expect(formatNameWithUnit('Water level', '')).toBe('Water level')
    expect(formatNameWithUnit('Water level [m]', 'm')).toBe('Water level [m]')
    expect(formatNameWithUnit('Water level (m)', 'm')).toBe('Water level (m)')
  })

  it('gives the unit alone for a series without a name', () => {
    expect(formatNameWithUnit('', 'm')).toBe('[m]')
    expect(formatNameWithUnit('', '')).toBe('')
  })
})

describe('groupSeriesNames', () => {
  it('puts the shared part and the unit in the title of a group', () => {
    const result = groupSeriesNames([
      { name: 'Turbidity Main Channel Alpha [1] Forecast', unit: 'NTU' },
      { name: 'Turbidity Main Channel Beta [1] Forecast', unit: 'NTU' },
      { name: 'Turbidity Main Channel Alpha [1] Hindcast', unit: 'NTU' },
      { name: 'Turbidity Main Channel Beta [1] Hindcast', unit: 'NTU' },
    ])
    expect(result.groups).toEqual([
      {
        title: 'Turbidity Main Channel',
        unit: 'NTU',
        label: 'Turbidity Main Channel [NTU]',
        members: [0, 1, 2, 3],
      },
    ])
    expect(shortNames(result)).toEqual([
      'Alpha Forecast',
      'Beta Forecast',
      'Alpha Hindcast',
      'Beta Hindcast',
    ])
    expect(result.names[0].fullName).toBe(
      'Turbidity Main Channel Alpha [1] Forecast [NTU]',
    )
    expect(result.names.map((name) => name.group)).toEqual([0, 0, 0, 0])
  })

  it('leaves a remark that all series have out of the short names', () => {
    const result = groupSeriesNames([
      { name: 'X A [1] Forecast', unit: 'm' },
      { name: 'X B [1] Forecast', unit: 'm' },
    ])
    expect(labels(result)).toEqual(['X [m]'])
    expect(shortNames(result)).toEqual(['A Forecast', 'B Forecast'])
    expect(result.names[1].fullName).toBe('X B [1] Forecast [m]')
  })

  it('keeps a remark that tells series apart', () => {
    const result = groupSeriesNames([
      { name: 'Discharge Weir [1] Forecast', unit: 'm3/s' },
      { name: 'Discharge Weir [2] Forecast', unit: 'm3/s' },
    ])
    expect(labels(result)).toEqual(['Discharge Weir [m3/s]'])
    expect(shortNames(result)).toEqual(['[1] Forecast', '[2] Forecast'])
  })

  it('keeps "Forecast" also when all series of the group have it', () => {
    const result = groupSeriesNames([
      { name: 'Level North Forecast', unit: 'm' },
      { name: 'Level South Forecast', unit: 'm' },
    ])
    expect(shortNames(result)).toEqual(['North Forecast', 'South Forecast'])
  })

  it('makes one group per shared part', () => {
    const result = groupSeriesNames([
      { name: 'Turbidity Main Channel Alpha', unit: 'mg/l' },
      { name: 'Turbidity Main Channel Beta', unit: 'mg/l' },
      { name: 'Oxygen Main Channel Alpha', unit: 'mg/l' },
      { name: 'Oxygen Main Channel Beta', unit: 'mg/l' },
    ])
    expect(labels(result)).toEqual([
      'Turbidity Main Channel [mg/l]',
      'Oxygen Main Channel [mg/l]',
    ])
    expect(result.groups.map((group) => group.members)).toEqual([
      [0, 1],
      [2, 3],
    ])
    expect(result.names.map((name) => name.group)).toEqual([0, 0, 1, 1])
  })

  it('prefers the longer shared part when no series is left alone', () => {
    const result = groupSeriesNames([
      { name: 'Water level A obs', unit: 'm' },
      { name: 'Water level A sim', unit: 'm' },
      { name: 'Water flow B obs', unit: 'm' },
      { name: 'Water flow B sim', unit: 'm' },
    ])
    expect(labels(result)).toEqual(['Water level A [m]', 'Water flow B [m]'])
    expect(shortNames(result)).toEqual(['obs', 'sim', 'obs', 'sim'])
  })

  it('keeps one group when a longer shared part would leave a series alone', () => {
    const result = groupSeriesNames([
      { name: 'Water level A obs', unit: 'm' },
      { name: 'Water level A sim', unit: 'm' },
      { name: 'Water flow B obs', unit: 'm' },
    ])
    expect(labels(result)).toEqual(['Water [m]'])
    expect(shortNames(result)).toEqual([
      'level A obs',
      'level A sim',
      'flow B obs',
    ])
  })

  it('never lets series with different units share a group', () => {
    const result = groupSeriesNames([
      { name: 'Station A level', unit: 'm' },
      { name: 'Station A flow', unit: 'm3/s' },
      { name: 'Station A stage', unit: 'm' },
    ])
    expect(result.groups.map((group) => group.title)).toEqual([
      undefined,
      undefined,
      undefined,
    ])
    expect(shortNames(result)).toEqual([
      'Station A level [m]',
      'Station A flow [m3/s]',
      'Station A stage [m]',
    ])
  })

  it('only groups series that are next to each other', () => {
    const result = groupSeriesNames([
      { name: 'Level A', unit: 'm' },
      { name: 'Flow A', unit: 'm' },
      { name: 'Level B', unit: 'm' },
    ])
    expect(result.groups).toHaveLength(3)
    expect(shortNames(result)).toEqual([
      'Level A [m]',
      'Flow A [m]',
      'Level B [m]',
    ])
  })

  it('uses the full name with its unit without a useful shared part', () => {
    const result = groupSeriesNames([
      { name: 'Rainfall', unit: 'mm' },
      { name: 'Discharge', unit: 'm3/s' },
      { name: 'Gate', unit: '' },
    ])
    expect(labels(result)).toEqual([undefined, undefined, undefined])
    expect(result.groups.map((group) => group.unit)).toEqual([
      'mm',
      'm3/s',
      undefined,
    ])
    expect(shortNames(result)).toEqual([
      'Rainfall [mm]',
      'Discharge [m3/s]',
      'Gate',
    ])
    expect(result.names.map((name) => name.fullName)).toEqual(
      shortNames(result),
    )
  })

  it('cuts only at whole words', () => {
    const result = groupSeriesNames([
      { name: 'Waterlevel North', unit: 'm' },
      { name: 'Waterline South', unit: 'm' },
    ])
    expect(labels(result)).toEqual([undefined, undefined])
  })

  it('keeps a word in every short name', () => {
    const result = groupSeriesNames([
      { name: 'Flow', unit: 'm3/s' },
      { name: 'Flow corrected', unit: 'm3/s' },
    ])
    expect(shortNames(result)).toEqual(['Flow [m3/s]', 'Flow corrected [m3/s]'])
  })

  it('does not take remarks or a dash alone as a title', () => {
    expect(
      labels(
        groupSeriesNames([
          { name: '[1] Alpha', unit: 'm' },
          { name: '[1] Beta', unit: 'm' },
        ]),
      ),
    ).toEqual([undefined, undefined])

    const dashed = groupSeriesNames([
      { name: 'Station A - level', unit: 'm' },
      { name: 'Station A - stage', unit: 'm' },
    ])
    expect(labels(dashed)).toEqual(['Station A [m]'])
    expect(shortNames(dashed)).toEqual(['level', 'stage'])
  })

  it('does not repeat a unit that is in the names', () => {
    const result = groupSeriesNames([
      { name: 'Level North [m]', unit: 'm' },
      { name: 'Level South [m]', unit: 'm' },
    ])
    expect(labels(result)).toEqual(['Level [m]'])
    expect(shortNames(result)).toEqual(['North', 'South'])
    expect(result.names[0].fullName).toBe('Level North [m]')
  })

  it('gives no two series the same header', () => {
    const same = groupSeriesNames([
      { name: 'Level North', unit: 'm' },
      { name: 'Level North', unit: 'm' },
      { name: 'Level North', unit: 'm' },
    ])
    expect(labels(same)).toEqual(['Level [m]'])
    expect(shortNames(same)).toEqual(['North', 'North (2)', 'North (3)'])

    const alone = groupSeriesNames([
      { name: 'Rainfall', unit: 'mm' },
      { name: 'Rainfall', unit: 'mm' },
    ])
    expect(shortNames(alone)).toEqual(['Rainfall [mm]', 'Rainfall [mm] (2)'])

    const groups = groupSeriesNames([
      { name: 'Level A obs', unit: 'm' },
      { name: 'Level A sim', unit: 'm' },
      { name: 'Flow', unit: 'm' },
      { name: 'Level A obs', unit: 'm' },
      { name: 'Level A sim', unit: 'm' },
    ])
    expect(labels(groups)).toEqual(['Level A [m]', undefined, 'Level A [m]'])
    expect(shortNames(groups)).toEqual([
      'obs',
      'sim',
      'Flow [m]',
      'obs (2)',
      'sim (2)',
    ])

    const nameless = groupSeriesNames([{ name: '' }, { name: '  ' }])
    expect(shortNames(nameless)).toEqual(['', '(2)'])
  })

  it('handles no series, long names and many series', () => {
    expect(groupSeriesNames([])).toEqual({ groups: [], names: [] })

    const long = 'Catchment '.repeat(40).trim()
    const result = groupSeriesNames([
      { name: `${long} upstream`, unit: 'mm' },
      { name: `${long} downstream`, unit: 'mm' },
    ])
    expect(result.groups[0].title).toBe(long)
    expect(shortNames(result)).toEqual(['upstream', 'downstream'])

    const many = groupSeriesNames(
      Array.from({ length: 500 }, (_, index) => ({
        name: `Ensemble member ${index}`,
        unit: 'm',
      })),
    )
    expect(labels(many)).toEqual(['Ensemble member [m]'])
    expect(new Set(shortNames(many)).size).toBe(500)
  })

  describe('a remark that all series of a group have', () => {
    it('is not in the title of the group, only in the full names', () => {
      const result = groupSeriesNames([
        { name: 'Level [1] North', unit: 'm' },
        { name: 'Level [1] South', unit: 'm' },
      ])

      expect(result.groups.map((group) => group.label)).toEqual(['Level [m]'])
      expect(result.groups[0].title).toBe('Level')
      expect(result.names.map((name) => name.shortName)).toEqual([
        'North',
        'South',
      ])
      expect(result.names.map((name) => name.fullName)).toEqual([
        'Level [1] North [m]',
        'Level [1] South [m]',
      ])
    })

    it('stays in the title when another group has the same names with another number', () => {
      const result = groupSeriesNames([
        { name: 'Level [1] North', unit: 'm' },
        { name: 'Level [1] South', unit: 'm' },
        { name: 'Level [2] North', unit: 'm' },
        { name: 'Level [2] South', unit: 'm' },
      ])

      expect(result.groups.map((group) => group.label)).toEqual([
        'Level [1] [m]',
        'Level [2] [m]',
      ])
      expect(result.names.map((name) => name.shortName)).toEqual([
        'North',
        'South',
        'North',
        'South',
      ])
    })

    it('stays in the short names where it is the difference', () => {
      const result = groupSeriesNames([
        { name: 'Level North [1]', unit: 'm' },
        { name: 'Level North [2]', unit: 'm' },
      ])

      expect(result.groups[0].label).toBe('Level North [m]')
      expect(result.names.map((name) => name.shortName)).toEqual(['[1]', '[2]'])
    })
  })
})
