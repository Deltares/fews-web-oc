import type { Page } from '@playwright/test'
import { createChartAnswers, type ChartsMock } from './lowWindowMocks'

const dashboardCss = `
.dashboard-container {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  grid-template-areas: 'a b' 'c d';
}`

/** The times of the map layer: every hour of a made-up day */
export const mapTimes = Array.from(
  { length: 24 },
  (_, hour) => `2026-12-25T${String(hour).padStart(2, '0')}:00:00Z`,
)

const hourly = {
  name: 'time',
  period: `${mapTimes[0]}/${mapTimes.at(-1)}/PT1H`,
}

/** When the tests start: halfway the times of the map, whatever day it is */
const startTime = '2026-12-25T10:00:00Z'

function mapLayer(name: string, title: string, times: string[]) {
  return {
    name,
    title,
    groupName: 'coast',
    groupTitle: 'Coast',
    times,
    firstValueTime: times[0],
    lastValueTime: times.at(-1),
    boundingBox: {
      crs: 'EPSG:3857',
      minx: '300000',
      miny: '6700000',
      maxx: '700000',
      maxy: '7100000',
    },
  }
}

/** A layer for every hour and one for every six hours */
const mapLayers = [
  mapLayer('currents', 'Currents', mapTimes),
  mapLayer(
    'waves',
    'Waves',
    mapTimes.filter((_, hour) => hour % 6 === 0),
  ),
]

const depths = { units: 'm', unitSymbol: 'm', lowerValue: -40, upperValue: 0 }
const legend = {
  layer: 'currents',
  unit: 'm/s',
  legend: ['#f7fbff', '#9ecae1', '#3182bd', '#08306b'].map((color, index) => ({
    lowerValue: index / 2,
    color,
  })),
}

/** Made-up levels, highest first, with the number of locations that cross each */
const crossedLevels = [
  { id: 'extreme', name: 'Extreme', severity: 3, count: 2 },
  { id: 'warning', name: 'Warning', severity: 2, count: 5 },
  { id: 'watch', name: 'Watch', severity: 1, count: 12 },
]
const crossings = crossedLevels.flatMap(({ id, severity, count }) =>
  Array.from({ length: count }, (_, index) => ({
    locationId: `${id}-${index}`,
    warningLevelId: id,
    parameterId: 'H',
    severity,
  })),
)
const crossedLocations = {
  type: 'FeatureCollection',
  features: crossings.map(({ locationId, severity }, index) => ({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [3 + (index % 5) / 2, 51.5 + Math.floor(index / 5) / 4],
    },
    properties: {
      locationId,
      locationName: `Gauge ${index + 1}`,
      thresholdSeverity: severity,
      thresholdIconName: `level-${severity}.svg`,
    },
  })),
}
const crossedThresholds = {
  id: 'coast',
  filterLocationsCount: crossings.length,
  levelThresholdWarningLevels: crossedLevels.map(({ id, name, severity }) => ({
    id,
    name,
    severity,
    icon: `level-${severity}.svg`,
    parameterWarningLevelCount: [],
  })),
  levelThresholdCrossings: crossings,
}
const levelIcon =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M8 1l7 14H1z" fill="#c2410c"/></svg>'

const emptyImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

/**
 * The web service for the story dashboard/DashboardDisplay/Panels: a grid of
 * two by two panels, three plots, a dynamic report, a report, a schematic
 * and the status of the imports.
 */
export async function mockDashboardWebService(
  page: Page,
  options: {
    css?: string
    chartsToolbar?: boolean
    /** The component settings are answered when this resolves */
    settings?: Promise<void>
    /** The settings of the report panels; the defaults without it */
    reportSettings?: Record<string, boolean>
    /** What the list of reports answers: an error, or no reports */
    reports?: 'error' | 'none'
    /** The name of the report; a short one without it */
    reportTitle?: string
    /** The only report is not the current one */
    reportNotCurrent?: boolean
    /** The report has an older analysis time as well */
    reportOlder?: boolean
    /** The dynamic report is for a time: one for every hour of the day */
    reportTimes?: boolean
    /** The schematic is for a time as well */
    ssdTimes?: boolean
    /** The map layer whose dates arrive late */
    slowLayer?: 'currents' | 'waves'
    /** Real charts, and the buttons of a display with those */
    charts?: ChartsMock
    /** The map layer has depths, and a legend */
    depths?: boolean
    /** The dynamic report has so many lines */
    reportLines?: number
    /** The dynamic report is for one of so many locations */
    reportLocations?: number
  } = {},
) {
  // The map opens at the time nearest to now. On another day that is its last
  // time, without a next one. The clock runs on: debounced code needs that.
  await page.clock.install({ time: new Date(startTime) })
  const css = options.css ?? dashboardCss
  const toolBar = (options.chartsToolbar ?? true) ? 'true' : 'false'
  // The style of the base map: an empty map
  await page.route(/^https?:\/\/(?!localhost)/, (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  )
  const getChartAnswer =
    options.charts &&
    createChartAnswers({ t0: Date.parse(startTime), ...options.charts })
  await page.route('**/test-fews/**', async (route) => {
    const url = route.request().url()
    const chartAnswer = getChartAnswer?.(new URL(url))
    if (chartAnswer) {
      return route.fulfill({ json: chartAnswer }).catch(() => undefined)
    }
    if (url.includes('/topology/thresholds')) {
      return route.fulfill({ json: { topologyNodes: [crossedThresholds] } })
    }
    if (url.includes('/locations?')) {
      return route.fulfill({ json: crossedLocations })
    }
    if (url.includes('.svg')) {
      return route.fulfill({ contentType: 'image/svg+xml', body: levelIcon })
    }
    if (url.includes('/resources/static/')) {
      return route.fulfill({ contentType: 'text/css', body: css })
    }
    if (url.includes('/wms')) {
      if (options.depths && /getlegendgraphic/i.test(url)) {
        return route.fulfill({ json: legend })
      }
      if (!/getcapabilities/i.test(url)) {
        return route.fulfill({ contentType: 'image/png', body: emptyImage })
      }
      const asked = new URL(url).searchParams.get('layers')
      const layers = mapLayers.filter(
        (layer) => asked === null || asked.split(',').includes(layer.name),
      )
      if (layers.some((layer) => layer.name === options.slowLayer)) {
        await new Promise((resolve) => setTimeout(resolve, 800))
      }
      return route.fulfill({
        json: {
          title: 'Story WMS',
          layers: layers.map((layer) => ({
            ...layer,
            ...(options.depths ? { elevation: depths } : {}),
          })),
        },
      })
    }
    if (url.includes('/ssd')) {
      if (url.includes('GetCapabilities')) {
        return route.fulfill({
          json: {
            title: 'Story schematics',
            displayGroups: [
              {
                name: 'pumps',
                title: 'Pumps',
                displayPanels: [
                  {
                    name: 'pumps',
                    title: 'Pumping station',
                    ...(options.ssdTimes ? { dimension: hourly } : {}),
                  },
                ],
              },
            ],
          },
        })
      }
      if (url.includes('GetAction')) {
        return route.fulfill({
          json: {
            results: [
              {
                type: 'PI',
                requests: [],
                config: {
                  // Without a subplot the chart closes at once
                  timeSeriesDisplay: {
                    title: 'Pump 1',
                    subplots: [{ items: [] }],
                  },
                },
              },
            ],
          },
        })
      }
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect id="pump-1" width="400" height="200" fill="none" stroke="currentColor"/></svg>',
      })
    }
    if (url.includes('/import/status')) {
      return route.fulfill({
        json: {
          importStatus: ['Rainfall', 'Weather'].map((dataFeed) => ({
            mcId: 'mc',
            dataFeed,
            directory: `/import/${dataFeed}`,
            lastSuccessfulTime: '2026-12-25T12:00:00Z',
            lastSuccessfulTimeBackgroundColor: '#43a047',
            lastSuccessfulFile: 'file.nc',
            filesSuccessfulCount: 4,
            filesFailedCount: 0,
          })),
        },
      })
    }
    if (url.includes('/export/status')) {
      return route.fulfill({ json: { exportStatus: [] } })
    }
    if (url.includes('/topology/actions')) {
      return route.fulfill({
        json: {
          results: [1, 2, 3].map((number, index) => ({
            requests: [],
            config: {
              timeSeriesDisplay: {
                title: `Display ${number}`,
                plotId: `plot-${number}`,
                index,
                subplots: [],
              },
            },
          })),
        },
      })
    }
    if (url.includes('/dynamicreportdisplays')) {
      return url.includes('capabilities')
        ? route.fulfill({
            json: {
              dynamicReportDisplayCapabilities: {
                ...(options.reportTimes ? { dimension: hourly } : {}),
                ...(options.reportLocations
                  ? {
                      selectableLocations: Array.from(
                        { length: options.reportLocations },
                        (_, index) => ({
                          id: `gauge-${index + 1}`,
                          name: `Station ${index + 1}`,
                        }),
                      ),
                    }
                  : {}),
              },
            },
          })
        : route.fulfill({
            contentType: 'text/html',
            body: `<h1>Overview</h1>${'<p>All rivers are below the first level.</p>'.repeat(options.reportLines ?? 1)}`,
          })
    }
    if (url.includes('/reports') && options.reports === 'error') {
      return route.fulfill({ status: 500, body: 'no reports today' })
    }
    if (url.includes('/reports') && options.reports === 'none') {
      return route.fulfill({ json: { reports: [] } })
    }
    if (url.includes('/reports')) {
      return route.fulfill({
        json: {
          reports: [
            {
              moduleInstanceId: 'Bulletin',
              moduleInstanceName: options.reportTitle ?? 'Daily bulletin',
              items: [
                {
                  moduleInstanceId: 'Bulletin',
                  taskRunId: 'run-1',
                  reportId: 1,
                  timeZero: '2026-12-25T00:00:00Z',
                  isCurrent: !options.reportNotCurrent,
                },
                ...(options.reportOlder
                  ? [
                      {
                        moduleInstanceId: 'Bulletin',
                        taskRunId: 'run-0',
                        reportId: 0,
                        timeZero: '2026-12-24T00:00:00Z',
                        isCurrent: false,
                      },
                    ]
                  : []),
              ],
            },
          ],
        },
      })
    }
    if (url.includes('/report')) {
      return route.fulfill({
        contentType: 'text/html',
        body: '<p>Bulletin of today</p>',
      })
    }
    if (url.includes('componentsettings')) await options.settings
    return route.fulfill({
      json: {
        permissions: [],
        webOCComponentSettings: {
          ...(options.reportSettings ? { report: options.reportSettings } : {}),
          charts: {
            general: { toolBar },
            timeSeriesChart: { enabled: !!options.charts },
            timeSeriesTable: { enabled: !!options.charts },
            verticalProfileChart: { enabled: false },
            metaDataPanel: { enabled: false },
            actions: { downloadData: !!options.charts },
          },
        },
      },
    })
  })
}
