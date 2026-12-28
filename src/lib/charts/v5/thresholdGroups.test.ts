import type {
  ActionRequest,
  TimeSeriesThreshold,
} from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { getLevelGroups, getRequestsWithThresholds } from './thresholdGroups'
import { getThresholdLevels } from './thresholds'

type Configured = [value: number, description: string]

const createItem = (id: string, thresholds: Configured[]) =>
  ({
    id,
    dataResources: [id],
    type: 'line',
    options: { y: { key: 'y', axisIndex: 0 } },
    thresholds: thresholds.map(([value, description]) => ({
      value,
      description,
      color: 'red',
    })),
  }) as unknown as ChartSeries

const createConfig = (...series: ChartSeries[]): ChartConfig => ({
  id: 'chart',
  title: '',
  yAxis: [{ kind: 'value' }],
  series,
})

function createSeries(thresholds?: TimeSeriesThreshold[]) {
  const series = new Series(new SeriesUrlRequest('test', '/level'))
  series.header.thresholds = thresholds
  return series
}

const header = (
  value: string,
  name: string | undefined,
  groupId?: string,
  rest: TimeSeriesThreshold = {},
): TimeSeriesThreshold => ({
  value,
  name,
  groupId,
  groupName: groupId && `Group ${groupId}`,
  ...rest,
})

/** The names of the groups of each configured threshold */
function getGroups(
  configured: Configured[],
  headers: TimeSeriesThreshold[] | undefined,
) {
  const config = createConfig(createItem('s0', configured))
  const resources = { s0: createSeries(headers) }
  const levels = getThresholdLevels(config, resources)
  const groups = getLevelGroups(levels, resources)
  return levels.map(({ id }) => groups.get(id)?.map(({ name }) => name) ?? [])
}

describe('getLevelGroups', () => {
  it('matches by value and by name or label', () => {
    expect(
      getGroups(
        [
          [1.5, 'High'],
          [2, 'Higher'],
        ],
        [
          header('1.50', 'High', 'a'),
          header('1.5', 'Other', 'b'),
          header('2.0', undefined, 'b', { label: ' Higher ' }),
        ],
      ),
    ).toEqual([['Group a'], ['Group b']])
  })

  it('has all groups of the same threshold', () => {
    expect(
      getGroups(
        [[1, 'High']],
        [header('1', 'High', 'a'), header('1', 'High', 'b')],
      ),
    ).toEqual([['Group a', 'Group b']])
  })

  it('matches a converted value by its name when that is unambiguous', () => {
    const headers = [header('11.5', 'High', 'a'), header('12', 'Higher', 'b')]
    expect(getGroups([[1.5, 'High']], headers)).toEqual([['Group a']])
    expect(
      getGroups([[1.5, 'High']], [...headers, header('13', 'High', 'b')]),
    ).toEqual([[]])
    expect(
      getGroups(
        [
          [1.5, 'High'],
          [2.5, 'High'],
        ],
        headers,
      ),
    ).toEqual([[], []])
  })

  it('matches another text by its value when that is unambiguous', () => {
    expect(getGroups([[1, '']], [header('1', 'High', 'a')])).toEqual([
      ['Group a'],
    ])
    expect(
      getGroups(
        [[1, 'Alarm']],
        [header('1', 'High', 'a'), header('1', 'Low', 'b')],
      ),
    ).toEqual([[]])
  })

  it('has no group without a match, a group or a header', () => {
    expect(getGroups([[1, 'High']], [header('2', 'Low', 'a')])).toEqual([[]])
    expect(getGroups([[0, 'High']], [header('', 'Low', 'a')])).toEqual([[]])
    expect(getGroups([[1, 'High']], [header('1', 'High')])).toEqual([[]])
    expect(getGroups([[1, 'High']], undefined)).toEqual([[]])
  })

  it('names a group without a name by its id', () => {
    expect(
      getGroups(
        [[1, 'High']],
        [{ value: '1', name: 'High', groupId: 'made-up' }],
      ),
    ).toEqual([['made-up']])
  })

  it('joins the groups of the series that share a level', () => {
    const config = createConfig(
      createItem('s0', [[1, 'High']]),
      createItem('s1', [[1, 'High']]),
    )
    const resources: Record<string, Series> = {
      s0: createSeries([header('1', 'High', 'a')]),
      's1[made-up:1]': createSeries([header('1', 'High', 'b')]),
    }
    resources['s1[made-up:1]'].ensemble = { requestKey: 's1', memberId: '1' }
    const levels = getThresholdLevels(config, resources)
    expect(levels).toHaveLength(1)
    expect(
      getLevelGroups(levels, resources)
        .get(levels[0].id)
        ?.map(({ id }) => id),
    ).toEqual(['a', 'b'])
  })
})

describe('getRequestsWithThresholds', () => {
  const getRequests = (request: string, item: Partial<ChartSeries> = {}) => {
    const requests = [
      { key: 's0', request },
      { key: 's1', request },
    ] as ActionRequest[]
    const series = [
      { ...createItem('s0', [[1, 'High']]), ...item },
      createItem('s1', []),
    ]
    return getRequestsWithThresholds({
      requests,
      subplots: [createConfig(...series)],
    }).map((result) => result.request)
  }

  it('only adds the parameter for series with thresholds', () => {
    const request = 'timeseries?locationIds=a%20b&convertDatum=true&x=1,2'
    expect(getRequests(request)).toEqual([
      `${request}&showThresholds=true`,
      request,
    ])
    expect(getRequests(request, { thresholdAxis: 'none' })[0]).toBe(request)
  })

  it('leaves a request that has it, and one of a grid', () => {
    for (const request of [
      'timeseries?showThresholds=false&locationIds=a',
      'rest/timeseries/grid?x=1',
    ]) {
      expect(getRequests(request)[0]).toBe(request)
    }
  })
})
