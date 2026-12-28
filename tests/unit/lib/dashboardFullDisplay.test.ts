import { describe, expect, it } from 'vite-plus/test'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import {
  dashboardFromQuery,
  dashboardReturnRoute,
  fullDisplayRoute,
  hasFullDisplay,
  shownFromProps,
  timeFromQuery,
  timeToQuery,
  withoutDashboardReturn,
  withTime,
} from '@/lib/dashboard/fullDisplay'

const node = (fields: Partial<TopologyNode>) =>
  ({ id: 'rivers', name: 'Rivers', ...fields }) as TopologyNode

const everything = node({
  displayId: 'levels',
  gridDisplaySelection: { plotId: 'rain' },
  reportDisplay: { reports: [] },
  dynamicReportDisplay: { id: 'overview' },
  scadaPanelId: 'weir',
} as Partial<TopologyNode>)

const dashboardNodeId = ['overview']

describe('hasFullDisplay', () => {
  it('needs the display that matches the component', () => {
    expect(hasFullDisplay('charts', node({ displayId: 'levels' }))).toBe(true)
    expect(hasFullDisplay('map', node({ displayId: 'levels' }))).toBe(false)
    expect(hasFullDisplay('report', node({}))).toBe(false)
    expect(hasFullDisplay('dynamic-report-display', everything)).toBe(true)
    expect(hasFullDisplay('schematic-status-display', everything)).toBe(true)
  })

  it('is false for components without a full display, and without a node', () => {
    expect(hasFullDisplay('embed-url', everything)).toBe(false)
    expect(hasFullDisplay('system-monitor', everything)).toBe(false)
    expect(hasFullDisplay('charts', undefined)).toBe(false)
  })
})

describe('shownFromProps', () => {
  it('takes what a route can take over, and nothing empty', () => {
    expect(
      shownFromProps({
        layerName: 'rain',
        locationIds: '',
        latitude: undefined,
        nodeId: 'rivers',
        topologyNode: everything,
      }),
    ).toEqual({ layerName: 'rain' })
    expect(shownFromProps(undefined)).toEqual({})
  })
})

describe('fullDisplayRoute', () => {
  const route = (
    component: Parameters<typeof hasFullDisplay>[0],
    shown = {},
    rest = {},
  ) =>
    fullDisplayRoute({
      panel: { component, node: everything, shown },
      topologyId: 'main',
      dashboardNodeId,
      ...rest,
    })

  it('opens the display of the component, with the way back', () => {
    expect(route('charts', { plotId: 'plot-2' })).toEqual({
      name: 'TopologyTimeSeries',
      params: { topologyId: 'main', nodeId: ['rivers'], plotId: 'plot-2' },
      query: { dashboard: ['overview'] },
    })
  })

  it('takes along what the user chose in the panel, before the way back', () => {
    const query = { report: 'Bulletin', taskRunId: 'run-0', reportId: '0' }
    const to = fullDisplayRoute({
      panel: { component: 'report', node: everything, query },
      topologyId: 'main',
      dashboardNodeId,
      time: '2026-12-25T05:00:00.000Z',
    })
    expect(to?.query).toEqual({
      ...query,
      dashboard: ['overview'],
      time: '2026-12-25T05:00:00.000Z',
    })
    // The query of a panel never replaces the way back or the time
    const clash = fullDisplayRoute({
      panel: {
        component: 'report',
        node: everything,
        query: { dashboard: 'elsewhere' },
      },
      dashboardNodeId,
    })
    expect(clash?.query).toEqual({ dashboard: ['overview'] })
  })

  it('opens a map at its location, else at its coordinates', () => {
    const shown = { layerName: 'rain', latitude: '52', longitude: '4' }
    expect(route('map', { ...shown, locationIds: 'weir-1' })).toMatchObject({
      name: 'TopologySpatialDisplayWithLocation',
      params: { layerName: 'rain', locationIds: 'weir-1' },
    })
    expect(route('map', shown)).toMatchObject({
      name: 'TopologySpatialDisplayWithCoordinates',
      params: shown,
    })
    // Half a coordinate is none
    expect(route('map', { latitude: '52' })?.name).toBe(
      'TopologySpatialDisplay',
    )
  })

  it('takes the panel and the object of a schematic along', () => {
    expect(route('schematic-status-display')).toMatchObject({
      name: 'TopologySchematicStatusDisplay',
      params: { panelId: 'weir' },
    })
    expect(
      route('schematic-status-display', { objectId: 'pump' }),
    ).toMatchObject({
      name: 'TopologySSDTimeSeriesDisplay',
      params: { panelId: 'weir', objectId: 'pump' },
    })
  })

  it('takes the time along, and addresses a leaf with its parent', () => {
    const to = route(
      'report',
      {},
      {
        time: '2026-12-25T05:00:00.000Z',
        parentNodeId: 'region',
        dashboardNodeId: ['region', 'overview'],
      },
    )
    expect(to?.params?.nodeId).toEqual(['region', 'rivers'])
    expect(to?.query).toEqual({
      dashboard: ['region', 'overview'],
      time: '2026-12-25T05:00:00.000Z',
    })
  })

  it('is undefined when the node has no such display', () => {
    expect(
      fullDisplayRoute({
        panel: { component: 'map', node: node({ displayId: 'levels' }) },
        dashboardNodeId,
      }),
    ).toBeUndefined()
    expect(route('embed-url')).toBeUndefined()
  })
})

describe('the time in the query', () => {
  it('is the time of a display that does not follow the current time', () => {
    const date = new Date('2026-12-25T05:00:00Z')
    expect(timeToQuery(date, false)).toBe('2026-12-25T05:00:00.000Z')
    expect(timeToQuery(date, true)).toBeUndefined()
    expect(timeToQuery(undefined, false)).toBeUndefined()
    expect(timeToQuery(new Date(Number.NaN), false)).toBeUndefined()
  })

  it('is read back, and ignored when it is no time', () => {
    expect(timeFromQuery({ time: '2026-12-25T05:00:00.000Z' })).toEqual(
      new Date('2026-12-25T05:00:00Z'),
    )
    expect(timeFromQuery({ time: ['2026-12-25T05:00:00.000Z', 'x'] })).toEqual(
      new Date('2026-12-25T05:00:00Z'),
    )
    expect(timeFromQuery({ time: 'yesterday' })).toBeUndefined()
    expect(timeFromQuery({ time: null })).toBeUndefined()
    expect(timeFromQuery({})).toBeUndefined()
  })

  it('replaces the time and keeps the rest of the query', () => {
    expect(withTime({ sidePanel: 'info', time: 'old' }, 'new')).toEqual({
      sidePanel: 'info',
      time: 'new',
    })
    expect(withTime({ sidePanel: 'info', time: 'old' }, undefined)).toEqual({
      sidePanel: 'info',
    })
  })
})

describe('the way back to the dashboard', () => {
  it('is the node id path in the query', () => {
    expect(dashboardFromQuery({ dashboard: 'overview' })).toEqual(['overview'])
    expect(dashboardFromQuery({ dashboard: ['region', 'overview'] })).toEqual([
      'region',
      'overview',
    ])
    expect(dashboardFromQuery({ dashboard: null })).toEqual([])
    expect(dashboardFromQuery({})).toEqual([])
  })

  it('leads to the dashboard at the time of the display', () => {
    expect(
      dashboardReturnRoute(
        { dashboard: ['region', 'overview'], time: 'old', sidePanel: 'info' },
        'main',
        '2026-12-25T07:00:00.000Z',
      ),
    ).toEqual({
      name: 'TopologyDashboard',
      params: { topologyId: 'main', nodeId: ['region', 'overview'] },
      query: { time: '2026-12-25T07:00:00.000Z' },
    })
    expect(
      dashboardReturnRoute({ dashboard: 'overview' }, undefined, undefined),
    ).toEqual({
      name: 'TopologyDashboard',
      params: { topologyId: undefined, nodeId: ['overview'] },
      query: {},
    })
  })

  it('is not there without a dashboard in the query', () => {
    expect(dashboardReturnRoute({ time: 'x' }, 'main', 'x')).toBeUndefined()
  })

  it('ends when the user goes to another node', () => {
    expect(
      withoutDashboardReturn({
        dashboard: 'overview',
        time: '2026-12-25T07:00:00.000Z',
        sidePanel: 'info',
      }),
    ).toEqual({ sidePanel: 'info' })
  })
})
