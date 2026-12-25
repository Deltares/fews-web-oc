import { test, expect, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'reports/dynamic/NodeScreenshotDialog/ScreenshotWorkspace'

// The dialog without the map display, which has its own tests
const ownParts =
  '.capture-content > :not(.preview-area), [data-testid="screenshot-time-status"], [data-name="ui-dialog-actions"]'

// 1x1 opaque blue PNG so MapLibre and canvas screenshot capture succeed offline
const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==',
  'base64',
)

const BOUNDING_BOX = {
  crs: 'EPSG:3857',
  minx: '400000',
  miny: '6700000',
  maxx: '520000',
  maxy: '6820000',
}

const LAYERS = [
  {
    name: 'wind_hourly',
    title: 'Regional atmospheric model',
    groupName: 'wind_group',
    groupTitle: 'Atmosphere',
    boundingBox: BOUNDING_BOX,
    onlyGrids: true,
    times: [
      '2026-12-25T01:00:00Z',
      '2026-12-25T02:00:00Z',
      '2026-12-25T03:00:00Z',
    ],
    timesDefault: '2026-12-25T03:00:00Z',
    firstValueTime: '2026-12-25T01:00:00Z',
    lastValueTime: '2026-12-25T03:00:00Z',
    styles: [{ name: 'wind_speed', title: 'Wind speed' }],
  },
  {
    name: 'currents_3d',
    title: 'Tidal currents',
    groupName: 'estuary_group',
    groupTitle: 'Estuary 3D',
    keywordList: [{ moduleInstanceId: 'Estuary 3D' }],
    boundingBox: BOUNDING_BOX,
    onlyGrids: true,
    elevation: {
      units: 'Meters',
      unitSymbol: 'm',
      lowerValue: -20,
      upperValue: 0,
      irregularTicks: [-20, -10, -5, 0],
    },
    times: [
      '2026-12-25T02:00:00Z',
      '2026-12-25T02:30:00Z',
      '2026-12-25T03:00:00Z',
    ],
    timesDefault: '2026-12-25T03:00:00Z',
    firstValueTime: '2026-12-25T02:00:00Z',
    lastValueTime: '2026-12-25T03:00:00Z',
    styles: [{ name: 'currents_speed', title: 'Current speed' }],
  },
  {
    name: 'north_level',
    title: 'North basin model',
    boundingBox: BOUNDING_BOX,
    onlyGrids: true,
    times: ['2026-12-25T02:00:00Z', '2026-12-25T03:00:00Z'],
    timesDefault: '2026-12-25T03:00:00Z',
    firstValueTime: '2026-12-25T02:00:00Z',
    lastValueTime: '2026-12-25T03:00:00Z',
    styles: [{ name: 'water_level', title: 'Water level' }],
  },
  {
    name: 'south_level',
    title: 'Highland terrain grid',
    boundingBox: BOUNDING_BOX,
    onlyGrids: true,
    elevation: {
      units: 'Meters',
      unitSymbol: 'm',
      lowerValue: 0,
      upperValue: 200,
      irregularTicks: [0, 50, 100, 200],
    },
    times: ['2026-12-25T02:00:00Z', '2026-12-25T02:30:00Z'],
    timesDefault: '2026-12-25T02:30:00Z',
    firstValueTime: '2026-12-25T02:00:00Z',
    lastValueTime: '2026-12-25T02:30:00Z',
    styles: [{ name: 'water_level', title: 'Water level' }],
  },
]

async function mockFewsEndpoints(page: Page, legendRequests: string[] = []) {
  await page.route('**/test-fews/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/basemap.json')) {
      return route.fulfill({
        json: {
          version: 8,
          sources: {
            land: {
              type: 'geojson',
              data: {
                type: 'Polygon',
                coordinates: [
                  [
                    [3.6, 51.4],
                    [4.5, 51.4],
                    [4.5, 51.9],
                    [3.6, 51.9],
                    [3.6, 51.4],
                  ],
                ],
              },
            },
          },
          layers: [
            {
              id: 'sea',
              type: 'background',
              paint: { 'background-color': '#93c5fd' },
            },
            {
              id: 'land',
              type: 'fill',
              source: 'land',
              paint: { 'fill-color': '#d6d3d1' },
            },
          ],
        },
      })
    }

    const wmsRequest = url.searchParams.get('request')
    if (wmsRequest === 'GetCapabilities') {
      const layerType = url.searchParams.get('layerType')
      if (layerType === 'static') {
        return route.fulfill({
          json: { title: 'Static', layers: [], groups: [] },
        })
      }
      const requestedLayer = url.searchParams.get('layers')
      const layers = requestedLayer
        ? LAYERS.filter((layer) => layer.name === requestedLayer)
        : LAYERS
      return route.fulfill({
        json: { title: 'Test WMS', layers, groups: [] },
      })
    }

    if (wmsRequest === 'GetLegendGraphic') {
      const range = url.searchParams.get('colorscalerange')
      legendRequests.push(
        `${url.searchParams.get('layers')}:${range ?? 'default'}`,
      )
      const [min, max] = range ? range.split(',').map(Number) : [0, 2]
      return route.fulfill({
        json: {
          title: 'Current speed',
          unit: 'm/s',
          legend: [
            { lowerValue: min, color: '#0ea5e9' },
            { lowerValue: max, color: '#ef4444' },
          ],
        },
      })
    }

    if (wmsRequest === 'GetMap') {
      return route.fulfill({
        contentType: 'image/png',
        body: ONE_PIXEL_PNG,
      })
    }

    if (url.pathname.includes('/timeseries/grid/maxvalues')) {
      return route.fulfill({ json: { timeSeries: [] } })
    }

    if (url.pathname.includes('/locations')) {
      return route.fulfill({
        json: {
          locations: [],
          geoJson: { type: 'FeatureCollection', features: [] },
        },
      })
    }

    return route.fulfill({ json: { permissions: [] } })
  })
}

test('starts at the dashboard map and edited report time, focuses the node field, searches parent names, and previews captions', async ({
  mount,
  page,
}) => {
  await mockFewsEndpoints(page)
  const component = await mount(story)

  // Edit the report at 03:30 CET (02:30Z), then advance the dashboard slider to 03:40 CET (02:40Z)
  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await component.locator('.tiptap #comment').click()
  await page.keyboard.type(' Updated.')
  await component
    .getByRole('button', { name: 'Advance dashboard time' })
    .click()
  await expect(component.getByTestId('dashboard-time')).toHaveText(
    '2026-12-25T02:40:00.000Z',
  )

  await component.getByRole('button', { name: 'Add screenshot' }).click()
  const dialog = page.getByRole('dialog', { name: 'Capture node screenshot' })
  await expect(dialog).toBeVisible()

  // Focus on opening lands on the node field, not the Close button
  const nodeField = dialog.getByRole('combobox', { name: 'Select node' })
  await expect(nodeField).toBeFocused()
  await expect(nodeField).toHaveValue(
    'Tidal currents · Estuary · map of this dashboard',
  )

  // Starts at the edited report's time (03:30 CET), not the dashboard slider's 03:40 CET, and does not follow current time
  await expect(
    dialog.getByRole('button', { name: 'Follow current time' }),
  ).toHaveAttribute('aria-pressed', 'false')
  await expect(dialog.getByTestId('screenshot-time-status')).toHaveText(
    'same time as the report',
  )
  await expect(dialog.getByTestId('screenshot-caption')).toHaveText(
    'Caption: Tidal currents, Estuary 3D, depth 0 m, 25 Dec 2026, 03:30 CET',
  )

  // Stepping the dialog's slider updates the dialog status and caption without touching the dashboard or report behind it
  await dialog.getByRole('button', { name: 'Next time step' }).click()
  await expect(dialog.getByTestId('screenshot-time-status')).toHaveText(
    'Map 04:00, report 03:30',
  )
  await expect(dialog.getByTestId('screenshot-caption')).toHaveText(
    'Caption: Tidal currents, Estuary 3D, depth 0 m, 25 Dec 2026, 04:00 CET',
  )
  await expect(component.getByTestId('dashboard-time')).toHaveText(
    '2026-12-25T02:40:00.000Z',
  )
  await expect(component.locator('#report-time')).toHaveText(
    '2026-12-25T02:30:00.000Z',
  )

  // Search finds nodes by parent name and distinguishes equal node names
  await nodeField.fill('North Basin')
  const northOption = page.getByRole('option', {
    name: 'Water level · North Basin',
  })
  await expect(northOption).toBeVisible()
  await expect(
    page.getByRole('option', { name: 'Water level · South Basin' }),
  ).toHaveCount(0)
  await northOption.click()

  // North Basin only has hourly times (03:00 CET and 04:00 CET), so nearest to 03:30 CET is 03:00 CET
  await expect(dialog.getByTestId('screenshot-time-status')).toHaveText(
    'Map 03:00, report 03:30',
  )
  await expect(dialog.getByTestId('screenshot-caption')).toHaveText(
    'Caption: Water level, North basin model, 25 Dec 2026, 03:00 CET',
  )

  // Add screenshot and verify caption in the report, then verify reopening keeps the last choice
  const addInDialog = dialog.getByRole('button', { name: 'Add screenshot' })
  // The dialog asks to try again as long as the map is loading
  await expect(async () => {
    if (await dialog.isVisible()) await addInDialog.click({ timeout: 1000 })
    await expect(dialog).toBeHidden({ timeout: 1000 })
  }).toPass()
  await expect(component.locator('.tiptap')).toContainText(
    'Water level, North basin model, 25 Dec 2026, 03:00 CET',
  )

  await component.getByRole('button', { name: 'Add screenshot' }).click()
  await expect(dialog).toBeVisible()
  await expect(nodeField).toHaveValue('Water level · North Basin')
})

test('keeps the time readable in a narrow preview, with the status at the caption', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockFewsEndpoints(page)
  const component = await mount(story, { density: 'touch' })
  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await component.getByRole('button', { name: 'Add screenshot' }).click()
  const dialog = page.getByRole('dialog', { name: 'Capture node screenshot' })

  const status = dialog.getByTestId('screenshot-time-status')
  await expect(status).toHaveText('same time as the report')
  await expect(
    dialog.locator('.datetime-slider').getByTestId('screenshot-time-status'),
  ).toHaveCount(0)
  // Nothing lies over the time
  await dialog
    .locator('.datetime-slider__date-time')
    .getByText('03:30')
    .click({ trial: true })
})

test('changes colour scale range only in the dialog and passes axe checks', async ({
  mount,
  page,
}) => {
  const legendRequests: string[] = []
  await mockFewsEndpoints(page, legendRequests)
  const component = await mount(story, { theme: 'dark' })

  await expect(component.getByTestId('app-colour-range')).toHaveText('0,2')

  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await component.getByRole('button', { name: 'Add screenshot' }).click()
  const dialog = page.getByRole('dialog', { name: 'Capture node screenshot' })
  await expect(dialog.getByTestId('screenshot-caption')).toContainText(
    'Tidal currents, Estuary 3D, depth 0 m',
  )

  // Open layer information in the dialog and adjust Min/Max
  await dialog.getByRole('button', { name: 'Layer information' }).click()
  const minInput = page.getByRole('textbox', { name: 'Min' })
  const maxInput = page.getByRole('textbox', { name: 'Max' })
  await expect(minInput).toHaveValue('0')
  await expect(maxInput).toHaveValue('2')

  await minInput.fill('0.5')
  await maxInput.fill('4.5')
  await maxInput.press('Enter')

  await expect
    .poll(() => legendRequests.includes('currents_3d:0.5,4.5'))
    .toBe(true)
  // App global store range stays unchanged
  await expect(component.getByTestId('app-colour-range')).toHaveText('0,2')

  await expectNoViolations(page, ownParts)
})

test('starts at the nearest branch map outside a dashboard, shows elevation captions, and passes axe in touch density', async ({
  mount,
  page,
}) => {
  await mockFewsEndpoints(page)
  const component = await mount(story, {
    dashboard: false,
    density: 'touch',
    initialNodeId: 'estuary-report',
  })

  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await component.getByRole('button', { name: 'Add screenshot' }).click()
  const dialog = page.getByRole('dialog', { name: 'Capture node screenshot' })
  const nodeField = dialog.getByRole('combobox', { name: 'Select node' })

  await expect(nodeField).toHaveValue('Tidal currents · Estuary')

  await nodeField.fill('South Basin')
  await page.getByRole('option', { name: 'Water level · South Basin' }).click()
  await expect(dialog.getByTestId('screenshot-caption')).toHaveText(
    'Caption: Water level, Highland terrain grid, elevation 0 m, 25 Dec 2026, 03:30 CET',
  )

  await expectNoViolations(page, ownParts)
})
