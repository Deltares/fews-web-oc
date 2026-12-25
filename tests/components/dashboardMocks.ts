import type { Page } from '@playwright/test'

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

const emptyImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

/**
 * The web service for the story dashboard/DashboardDisplay/Panels: a grid of
 * two by two panels, three plots, a dynamic report and a report.
 */
export async function mockDashboardWebService(
  page: Page,
  options: {
    css?: string
    chartsToolbar?: boolean
    /** The component settings are answered when this resolves */
    settings?: Promise<void>
  } = {},
) {
  const css = options.css ?? dashboardCss
  const toolBar = (options.chartsToolbar ?? true) ? 'true' : 'false'
  // The style of the base map: an empty map
  await page.route(/^https?:\/\/(?!localhost)/, (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  )
  await page.route('**/test-fews/**', async (route) => {
    const url = route.request().url()
    if (url.includes('/resources/static/')) {
      return route.fulfill({ contentType: 'text/css', body: css })
    }
    if (url.includes('/wms')) {
      if (!/getcapabilities/i.test(url)) {
        return route.fulfill({ contentType: 'image/png', body: emptyImage })
      }
      return route.fulfill({
        json: {
          title: 'Story WMS',
          layers: [
            {
              name: 'currents',
              title: 'Currents',
              groupName: 'coast',
              groupTitle: 'Coast',
              times: mapTimes,
              firstValueTime: mapTimes[0],
              lastValueTime: mapTimes.at(-1),
              boundingBox: {
                crs: 'EPSG:3857',
                minx: '300000',
                miny: '6700000',
                maxx: '700000',
                maxy: '7100000',
              },
            },
          ],
        },
      })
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
        ? route.fulfill({ json: { dynamicReportDisplayCapabilities: {} } })
        : route.fulfill({
            contentType: 'text/html',
            body: '<h1>Overview</h1><p>All rivers are below the first level.</p>',
          })
    }
    if (url.includes('/reports')) {
      return route.fulfill({
        json: {
          reports: [
            {
              moduleInstanceId: 'Bulletin',
              moduleInstanceName: 'Daily bulletin',
              items: [
                {
                  moduleInstanceId: 'Bulletin',
                  taskRunId: 'run-1',
                  reportId: 1,
                  timeZero: '2026-12-25T00:00:00Z',
                  isCurrent: true,
                },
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
          charts: {
            general: { toolBar },
            timeSeriesChart: { enabled: false },
            timeSeriesTable: { enabled: false },
            verticalProfileChart: { enabled: false },
            metaDataPanel: { enabled: false },
            actions: { downloadData: false },
          },
        },
      },
    })
  })
}
