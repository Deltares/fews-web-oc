import { test, expect, type Page } from '@playwright/test'

// The navigation, map, time series and a side panel on a laptop. The backend
// is mocked, so the names and values are made up.

const nodes = ['Water level', 'Discharge', 'Rainfall'].map((name, i) => ({
  id: `n${i}`,
  name,
  filterIds: ['f'],
  gridDisplaySelection: { plotId: 'p' },
  // Opens a side panel by itself
  ...(name === 'Rainfall' && { componentSettingsId: 'task_overview' }),
}))

const layer = {
  name: 'p',
  title: 'Water level',
  times: ['2026-01-01T00:00:00Z', '2026-01-01T01:00:00Z'],
  boundingBox: {
    crs: 'EPSG:3857',
    minx: '300000',
    miny: '6500000',
    maxx: '800000',
    maxy: '7100000',
  },
  styles: [],
}

const locationName = 'Pumping station with a rather long name near the harbour'

const locations = [
  { locationId: 'a', locationName, lat: '52', lon: '5' },
  { locationId: 'b', locationName: 'Weir', lat: '52.2', lon: '5.2' },
]

const imports = ['Radar', 'Observations.With.A.Very.Long.Feed.Name.Hourly'].map(
  (dataFeed, i) => ({
    dataFeed,
    directory: `/import/${dataFeed}`,
    lastImportTime: '2026-01-01T00:00:00Z',
    lastFileImported: 'file.nc',
    fileFailed: i,
    filesReadCount: 10,
    filesImported: 10,
    filesFailed: i,
  }),
)

const events = Array.from({ length: 48 }, (_, hour) => ({
  date: `2026-01-0${1 + Math.floor(hour / 24)}`,
  time: `${String(hour % 24).padStart(2, '0')}:00:00`,
  value: String(Math.sin(hour / 4).toFixed(2)),
  flag: '0',
}))

async function mockBackend(page: Page) {
  await page.route('**/FewsWebServices/**', (route) => {
    const url = route.request().url()
    const json = (body: unknown) => route.fulfill({ json: body })
    if (url.includes('/weboc/config?'))
      return json({
        general: {
          sidePanel: {
            taskOverview: { enabled: true },
            importStatus: { enabled: true },
            nonCurrentData: { enabled: true },
            runTask: { enabled: true },
            documentFile: { enabled: true },
          },
        },
        components: [
          {
            id: 't',
            type: 'TopologyDisplay',
            title: 'Topology',
            showInNavigationMenu: true,
            topologyDisplayNodes: nodes.map(({ id }) => id),
          },
        ],
      })
    if (url.includes('/weboc/config/componentsettings'))
      return json({
        webOCComponentSettings: {
          id: 'task_overview',
          sidePanel: { showComponent: 'taskOverview' },
        },
      })
    if (url.includes('/topology/nodes')) return json({ topologyNodes: nodes })
    if (url.includes('GetCapabilities')) return json({ layers: [layer] })
    if (url.includes('/import/status')) return json({ importStatus: imports })
    if (url.includes('/filters/actions'))
      return json({
        results: [
          {
            type: 'PI',
            assets: [],
            config: {
              timeSeriesDisplay: {
                title: locationName,
                subplots: [
                  {
                    items: [
                      {
                        type: 'line',
                        label: 'H',
                        legend: 'Observed',
                        request: 'series',
                        color: '#1f77b4',
                        lineStyle: 'solid;thin',
                      },
                    ],
                  },
                ],
              },
            },
            requests: [
              {
                key: 'series',
                request:
                  'rest/fewspiservice/v1/timeseries?filterId=f&locationIds=a',
              },
            ],
          },
        ],
      })
    if (url.includes('/timeseries?'))
      return json({
        timeSeries: [
          {
            header: {
              type: 'instantaneous',
              locationId: 'a',
              parameterId: 'H',
              stationName: locationName,
              units: 'm',
              missVal: 'NaN',
              timeStep: { unit: 'second', multiplier: '3600' },
              startDate: { date: '2026-01-01', time: '00:00:00' },
              endDate: { date: '2026-01-02', time: '23:00:00' },
            },
            events,
          },
        ],
      })
    if (url.includes('/locations?')) {
      if (url.includes('GEO_JSON'))
        return json({
          type: 'FeatureCollection',
          features: locations.map(({ lat, lon, ...properties }) => ({
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [Number(lon), Number(lat)],
            },
            properties,
          })),
        })
      return json({ locations })
    }
    return route.abort()
  })
}

interface Options {
  width?: number
  layout?: string
  density?: string
  storedWidth?: number
}

async function openMap(page: Page, options: Options = {}, path = '') {
  const { width = 1366, layout = 'framed', density = 'comfortable' } = options
  const settings = [
    { id: 'ui.layout', type: 'oneOfMultiple', value: layout },
    { id: 'ui.density', type: 'oneOfMultiple', value: density },
  ]
  await page.addInitScript(
    ([value, stored]) => {
      localStorage.setItem('weboc-user-settings-v1.0.0', value)
      if (stored) localStorage.setItem('weboc-side-panel-width-v1.0.0', stored)
    },
    [JSON.stringify(settings), String(options.storedWidth ?? '')],
  )
  await page.setViewportSize({ width, height: 768 })
  await mockBackend(page)
  await page.goto(`/topology/t/node/n0/map/p${path}`)
  // The first page of a cold server takes longer than the default 5 s
  await expect(page.locator('.datetime-slider')).toBeAttached({
    timeout: 30_000,
  })
}

// Leaves room for that first page in the 10 s of the config
test.describe.configure({ timeout: 45_000 })

const withLocation = '/location/a'

const navigation = (page: Page) =>
  page.locator('[data-name="ui-navigation-drawer"]')
const map = (page: Page) => page.locator('.mapcomponent__controls-container')
const closeTimeSeries = (page: Page) =>
  page.getByRole('button', { name: 'Close time series' })
const sidePanel = (page: Page) =>
  page.locator('#main-side-panel').getByRole('complementary')
const panelButton = (page: Page, name = 'Import status') =>
  page.locator('.side-panel-rail').getByRole('button', { name, exact: true })

async function widthOf(locator: ReturnType<typeof sidePanel>) {
  return Math.round((await locator.boundingBox())?.width ?? 0)
}

/** The panes of the time series split, from its own element */
const content = (page: Page) =>
  page.locator('[data-name="ui-main"] [data-slot="resizable-panel"]').first()

test('the map, the time series and a side panel fit next to each other', async ({
  page,
}) => {
  await openMap(page, {}, withLocation)
  await expect(closeTimeSeries(page)).toBeVisible()
  await expect(navigation(page)).toHaveCSS('width', '320px')

  await panelButton(page).click()
  await expect(sidePanel(page)).toBeVisible()
  expect(await widthOf(sidePanel(page))).toBe(380)
  expect(await widthOf(navigation(page))).toBeLessThanOrEqual(56)
  expect(await widthOf(content(page))).toBeGreaterThanOrEqual(840)
  await expect(map(page)).toBeVisible()
  await expect(closeTimeSeries(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Map' })).toHaveCount(0)

  await panelButton(page).click()
  await expect(navigation(page)).toHaveCSS('width', '320px')
})

test('the collapsed navigation has named links and opens on hover', async ({
  page,
}) => {
  await openMap(page)
  await panelButton(page).click()
  await expect(sidePanel(page)).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  await nav.getByRole('link', { name: 'Discharge' }).click()
  await expect(page).toHaveURL(/node\/n1/)
  await expect(nav).toHaveCSS('width', '320px')
  // Over the content, which keeps its place
  await expect(navigation(page)).not.toHaveCSS('width', '320px')
  await page.mouse.move(700, 400)
  await expect(nav).not.toHaveCSS('width', '320px')
})

test('the focus stays on a link in the collapsed navigation', async ({
  page,
}) => {
  await openMap(page)
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  const link = nav.getByRole('link', { name: 'Rainfall' })
  await link.press('Enter')
  await expect(sidePanel(page)).toHaveAccessibleName('Task overview')
  await expect(navigation(page)).not.toHaveCSS('width', '320px')
  await expect(link).toBeFocused()
})

test('the content resizes once when a side panel opens and closes', async ({
  page,
}) => {
  await openMap(page, {}, withLocation)
  await expect(closeTimeSeries(page)).toBeVisible()
  await page.evaluate(() => {
    const widths: number[] = []
    Object.assign(globalThis, { widths })
    const element = document.querySelector('.maplibregl-map')!
    new ResizeObserver(([entry]) =>
      widths.push(Math.round(entry.contentRect.width)),
    ).observe(element)
  })
  const widths = () =>
    page.evaluate(() => (globalThis as unknown as { widths: number[] }).widths)
  await expect.poll(async () => (await widths()).length).toBe(1)

  for (const count of [2, 3]) {
    await panelButton(page).click()
    await expect.poll(async () => (await widths()).length).toBe(count)
    // Longer than the animation of the navigation
    await page.waitForTimeout(400)
    expect(await widths()).toHaveLength(count)
  }
  const [before, , after] = await widths()
  expect(after).toBe(before)
})

test('a navigation opened by hand stays until the panel closes', async ({
  page,
}) => {
  await openMap(page, {}, withLocation)
  const toggle = page.getByRole('button', { name: 'Toggle navigation' })
  await panelButton(page).click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(navigation(page)).toHaveCSS('width', '320px')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  // Another panel is still a panel
  await panelButton(page, 'Task overview').click()
  await expect(sidePanel(page)).toHaveAccessibleName('Task overview')
  await expect(navigation(page)).toHaveCSS('width', '320px')

  await panelButton(page, 'Task overview').click()
  await panelButton(page).click()
  await expect(navigation(page)).not.toHaveCSS('width', '320px')
})

test('a stored panel width is limited, not changed', async ({ page }) => {
  await openMap(page, { storedWidth: 700 }, withLocation)
  await panelButton(page).click()
  await expect(sidePanel(page)).toBeVisible()
  expect(await widthOf(content(page))).toBe(840)
  expect(await widthOf(sidePanel(page))).toBeGreaterThan(380)
  await page.setViewportSize({ width: 1920, height: 900 })
  await expect.poll(() => widthOf(sidePanel(page))).toBe(700)
})

test('nothing changes from 1536px', async ({ page }) => {
  await openMap(page, { width: 1536 }, withLocation)
  await panelButton(page).click()
  await expect(sidePanel(page)).toBeVisible()
  expect(await widthOf(sidePanel(page))).toBe(450)
  await expect(navigation(page)).toHaveCSS('width', '320px')
})

test('the buttons of the time series stay on one row on a phone', async ({
  page,
}) => {
  await openMap(page, { width: 390, density: 'touch' }, withLocation)
  const map = page.getByRole('button', { name: 'Map', exact: true })
  const top = async (locator: typeof map) => (await locator.boundingBox())?.y
  await expect(map).toBeVisible()
  expect(await top(closeTimeSeries(page))).toBe(await top(map))
  await map.click()
  await expect(
    page.getByRole('button', { name: 'Time series', exact: true }),
  ).toBeFocused()
})

test('a narrow window switches between the map and the time series', async ({
  page,
}) => {
  await openMap(page, { width: 800 }, withLocation)
  await expect(closeTimeSeries(page)).toBeVisible()
  await expect(map(page)).toBeHidden()

  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await expect(map(page)).toBeVisible()
  await expect(page).toHaveURL(/\/location\/a/)
  const back = page.getByRole('button', { name: 'Time series', exact: true })
  await expect(back).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(map(page)).toBeHidden()
  await expect(closeTimeSeries(page)).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Map', exact: true }),
  ).toBeFocused()
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('the focus goes to the menu button when the navigation closes under it', async ({
    page,
  }) => {
    await openMap(page, { density: 'touch' })
    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    await nav.getByRole('link', { name: 'Rainfall' }).press('Enter')
    await expect(sidePanel(page)).toHaveAccessibleName('Task overview')
    await expect(nav).toBeHidden()
    await expect(
      page.getByRole('button', { name: 'Toggle navigation' }),
    ).toBeFocused()
  })

  test('the focus stays where it is outside the navigation', async ({
    page,
  }) => {
    await openMap(page, { density: 'touch' })
    await panelButton(page).press('Enter')
    await expect(sidePanel(page)).toBeVisible()
    await expect(navigation(page)).toHaveCSS('width', '0px')
    await expect(panelButton(page)).toBeFocused()
  })

  test('the navigation closes while a side panel is open', async ({ page }) => {
    await openMap(page, { density: 'touch' }, withLocation)
    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    const toggle = page.getByRole('button', { name: 'Toggle navigation' })
    await expect(navigation(page)).toHaveCSS('width', '320px')

    await panelButton(page).tap()
    await expect(sidePanel(page)).toBeVisible()
    await expect(navigation(page)).toHaveCSS('width', '0px')
    await expect(nav).toBeHidden()
    expect(await widthOf(content(page))).toBeGreaterThanOrEqual(840)
    await expect(map(page)).toBeVisible()

    await toggle.tap()
    await expect(navigation(page)).toHaveCSS('width', '320px')
    await expect(nav.getByRole('link', { name: 'Discharge' })).toBeVisible()
    await toggle.tap()
    await expect(nav).toBeHidden()

    await panelButton(page).tap()
    await expect(navigation(page)).toHaveCSS('width', '320px')
  })
})
