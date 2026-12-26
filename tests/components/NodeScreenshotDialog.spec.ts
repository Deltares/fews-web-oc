import { test, expect, type Locator, type Page } from '@playwright/test'
import { crc32, deflateSync } from 'node:zlib'
import { expectNoViolations } from './axe'

const story = 'reports/dynamic/NodeScreenshotDialog/ScreenshotWorkspace'

// The dialog without the map display, which has its own tests
const ownParts =
  '.capture-content > :not(.preview-area), [data-testid="screenshot-time-status"], [data-name="ui-dialog-actions"]'

/** One opaque pixel, so MapLibre and the canvas capture succeed offline */
function createPng(rgb: number[]) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const frame = Buffer.alloc(8 + body.length)
    frame.writeUInt32BE(data.length, 0)
    body.copy(frame, 4)
    frame.writeUInt32BE(crc32(body), 4 + body.length)
    return frame
  }
  // 1 x 1 pixel, 8 bits, RGB
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from([0, ...rgb]))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** The velocities of 2 x 2 pixels as FEWS sends them for streamlines */
function createVelocityTiff() {
  const velocityScale = [2 / 255, 2 / 255, 0]
  const velocityOffset = [-1, -1, 0, 0, 0, 0]
  const tiff = Buffer.alloc(300)
  const [bitsAt, pixelsAt, doublesAt] = [200, 208, 220]
  let entryAt = 10
  const addEntry = (
    tag: number,
    type: number,
    count: number,
    value: number,
  ) => {
    tiff.writeUInt16LE(tag, entryAt)
    tiff.writeUInt16LE(type, entryAt + 2)
    tiff.writeUInt32LE(count, entryAt + 4)
    tiff.writeUInt32LE(value, entryAt + 8)
    entryAt += 12
  }
  const [short, long, double] = [3, 4, 12]
  tiff.write('II*\0')
  tiff.writeUInt32LE(8, 4)
  tiff.writeUInt16LE(11, 8)
  addEntry(256, short, 1, 2) // Width
  addEntry(257, short, 1, 2) // Height
  addEntry(258, short, 3, bitsAt)
  addEntry(259, short, 1, 1) // No compression
  addEntry(262, short, 1, 2) // RGB
  addEntry(273, long, 1, pixelsAt)
  addEntry(277, short, 1, 3) // Samples per pixel
  addEntry(278, short, 1, 2) // Rows per strip
  addEntry(279, long, 1, 12) // Bytes of the pixels
  addEntry(33550, double, 3, doublesAt)
  addEntry(33922, double, 6, doublesAt + 24)
  ;[8, 8, 8].forEach((bits, i) => tiff.writeUInt16LE(bits, bitsAt + 2 * i))
  tiff.fill(200, pixelsAt, pixelsAt + 12)
  ;[...velocityScale, ...velocityOffset].forEach((value, i) =>
    tiff.writeDoubleLE(value, doublesAt + 8 * i),
  )
  return tiff
}

const RED = [255, 0, 0]
const BLUE = [0, 0, 255]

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
  {
    name: 'drift',
    title: 'Surface drift model',
    boundingBox: BOUNDING_BOX,
    onlyGrids: true,
    animatedVectors: { coordinateSystem: 'EPSG:3857', numberOfParticles: 10 },
    times: ['2026-12-25T02:00:00Z', '2026-12-25T02:30:00Z'],
    timesDefault: '2026-12-25T02:30:00Z',
    firstValueTime: '2026-12-25T02:00:00Z',
    lastValueTime: '2026-12-25T02:30:00Z',
    styles: [{ name: 'drift_speed', title: 'Drift speed' }],
  },
  {
    name: 'survey',
    title: 'Survey without values',
    boundingBox: BOUNDING_BOX,
    onlyGrids: true,
    times: [],
    styles: [{ name: 'survey', title: 'Survey' }],
  },
]

/** Keeps the answers to some requests back until they are released */
function createHold() {
  let release = () => {}
  let isHeld: (query: URLSearchParams) => boolean = () => false
  let released = Promise.resolve()
  let isFailing: typeof isHeld = () => false
  return {
    hold(match: typeof isHeld) {
      isHeld = match
      released = new Promise((resolve) => (release = resolve))
    },
    release: () => release(),
    /** Answers these requests with an error, until called without a match */
    fail: (match: typeof isHeld = () => false) => (isFailing = match),
    isFailing: (query: URLSearchParams) => isFailing(query),
    wait: (query: URLSearchParams) => (isHeld(query) ? released : undefined),
  }
}

async function mockFewsEndpoints(
  page: Page,
  legendRequests: string[] = [],
  held = createHold(),
) {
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
    await held.wait(url.searchParams)
    if (held.isFailing(url.searchParams)) return route.fulfill({ status: 500 })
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
      if (url.searchParams.get('format') === 'image/tiff') {
        return route.fulfill({
          contentType: 'image/tiff',
          body: createVelocityTiff(),
        })
      }
      const isLater = url.searchParams.get('time')?.includes('T03:00')
      return route.fulfill({
        contentType: 'image/png',
        body: createPng(isLater ? BLUE : RED),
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
    'Caption: Tidal currents, Estuary 3D, level 0 m, 25 Dec 2026, 03:30 CET',
  )

  // Stepping the dialog's slider updates the dialog status and caption without touching the dashboard or report behind it
  await dialog.getByRole('button', { name: 'Next time step' }).click()
  await expect(dialog.getByTestId('screenshot-time-status')).toHaveText(
    'Map 04:00, report 03:30',
  )
  await expect(dialog.getByTestId('screenshot-caption')).toHaveText(
    'Caption: Tidal currents, Estuary 3D, level 0 m, 25 Dec 2026, 04:00 CET',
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
  await addInDialog.click()
  await expect(dialog).toBeHidden()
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
    'Tidal currents, Estuary 3D, level 0 m',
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

test('starts at the nearest branch map outside a dashboard, shows the level in the caption, and passes axe in touch density', async ({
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
    'Caption: Water level, Highland terrain grid, level 0 m, 25 Dec 2026, 03:30 CET',
  )

  await expectNoViolations(page, ownParts)
})

async function openDialog(
  page: Page,
  mount: (story: string) => Promise<Locator>,
) {
  const component = await mount(story)
  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await component.getByRole('button', { name: 'Add screenshot' }).click()
  const dialog = page.getByRole('dialog', { name: 'Capture node screenshot' })
  return {
    component,
    dialog,
    nodeField: dialog.getByRole('combobox', { name: 'Select node' }),
    caption: dialog.getByTestId('screenshot-caption'),
    blocker: dialog.getByTestId('screenshot-blocker'),
    add: dialog.getByRole('button', { name: 'Add screenshot' }),
  }
}

test('waits for the picture of the time in the caption', async ({
  mount,
  page,
}) => {
  const held = createHold()
  await mockFewsEndpoints(page, [], held)
  const { component, dialog, caption, blocker, add } = await openDialog(
    page,
    mount,
  )
  await expect(add).toBeEnabled()
  await expect(blocker).toBeEmpty()

  // Add right after a step, before the new picture is even requested
  held.hold(
    (query) =>
      query.get('request') === 'GetMap' &&
      !!query.get('time')?.includes('T03:00'),
  )
  await dialog
    .getByRole('button', { name: 'Next time step' })
    .evaluate((next: HTMLElement) => {
      next.click()
      const buttons = next.closest('dialog, [role="dialog"]')!
      return new Promise((resolve) =>
        requestAnimationFrame(() => {
          buttons
            .querySelector<HTMLElement>('.mdi-camera')!
            .closest('button')!
            .click()
          resolve(undefined)
        }),
      )
    })
  await expect(caption).toContainText('04:00 CET')
  await expect(add).toBeDisabled()
  await expect(blocker).toHaveText(
    'Waiting until the map shows the data of the caption.',
  )
  await expect(add).toHaveAccessibleDescription(
    'Waiting until the map shows the data of the caption.',
  )
  await expect(
    component.locator('.tiptap img[data-report-screenshot]'),
  ).toHaveCount(0)
  await expectNoViolations(page, ownParts)

  held.release()
  // The reason disappears together with what it explains
  await expect(add).toBeEnabled()
  expect(await blocker.textContent()).toBe('')
  await add.click()
  await expect(dialog).toBeHidden()
  await expect(component.locator('.tiptap')).toContainText('04:00 CET')
  const pixel = await component
    .locator('.tiptap img[data-report-screenshot]')
    .evaluate(async (image: HTMLImageElement) => {
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      const { data } = context.getImageData(
        canvas.width / 2,
        canvas.height / 2,
        1,
        1,
      )
      return [...data.slice(0, 3)]
    })
  // The colour of 04:00
  expect(pixel).toEqual(BLUE)
})

test('waits for streamlines, which load outside the map', async ({
  mount,
  page,
}) => {
  // The animation is slow to draw without a graphics card
  await page.setViewportSize({ width: 480, height: 480 })
  const held = createHold()
  await mockFewsEndpoints(page, [], held)
  const { dialog, nodeField, caption, blocker, add } = await openDialog(
    page,
    mount,
  )
  await expect(add).toBeEnabled()
  held.hold(
    (query) =>
      query.get('request') === 'GetMap' && query.get('layers') === 'drift',
  )
  await nodeField.fill('Surface drift')
  await page.getByRole('option', { name: 'Surface drift' }).click()
  await expect(caption).toContainText('03:30 CET')
  await expect(blocker).toHaveText(
    'Waiting until the map shows the data of the caption.',
  )
  await expect(add).toBeDisabled()
  held.release()
  await expect(add).toBeEnabled()

  await dialog.getByRole('button', { name: 'Previous time step' }).click()
  await expect(caption).toContainText('03:00 CET')
  await expect(add).toBeEnabled()
})

test('shows no caption while the layer is not known yet', async ({
  mount,
  page,
}) => {
  const held = createHold()
  await mockFewsEndpoints(page, [], held)
  const { nodeField, caption, add } = await openDialog(page, mount)
  await expect(caption).toContainText('Estuary 3D')
  await expect(add).toBeEnabled()

  held.hold(
    (query) =>
      query.get('request') === 'GetCapabilities' &&
      query.get('layers') === 'north_level',
  )
  await nodeField.fill('North Basin')
  await page.getByRole('option', { name: 'Water level · North Basin' }).click()
  await expect(page.getByTestId('screenshot-blocker')).not.toBeEmpty()
  await expect(caption).toHaveCount(0)
  await expect(add).toBeDisabled()

  held.release()
  await expect(caption).toHaveText(
    'Caption: Water level, North basin model, 25 Dec 2026, 03:00 CET',
  )
  await expect(add).toBeEnabled()
})

test('says that a layer without times cannot be added', async ({
  mount,
  page,
}) => {
  await mockFewsEndpoints(page)
  const { nodeField, caption, blocker, add } = await openDialog(page, mount)
  await nodeField.fill('Old survey')
  await page.getByRole('option', { name: 'Old survey' }).click()
  await expect(blocker).toHaveText(
    'This layer has no times, so it cannot be added.',
  )
  await expect(add).toBeDisabled()
  await expect(caption).toHaveCount(0)
})

const FAILED =
  'The map data could not be loaded. Change the time or layer, or move the map to try again.'

test('says that the map image failed and recovers with another time', async ({
  mount,
  page,
}) => {
  const held = createHold()
  await mockFewsEndpoints(page, [], held)
  const { dialog, blocker, add } = await openDialog(page, mount)
  await expect(add).toBeEnabled()

  held.fail((query) => query.get('request') === 'GetMap')
  await dialog.getByRole('button', { name: 'Next time step' }).click()
  await expect(blocker).toHaveText(FAILED)
  await expect(add).toBeDisabled()

  held.fail()
  await dialog.getByRole('button', { name: 'Previous time step' }).click()
  await expect(add).toBeEnabled()
  await expect(blocker).toBeEmpty()
})

test('says that the legend failed and recovers with another range', async ({
  mount,
  page,
}) => {
  const held = createHold()
  await mockFewsEndpoints(page, [], held)
  const { dialog, blocker, add } = await openDialog(page, mount)
  await expect(add).toBeEnabled()

  held.fail(
    (query) =>
      query.get('request') === 'GetLegendGraphic' &&
      query.get('colorscalerange') === '0,9',
  )
  await dialog.getByRole('button', { name: 'Layer information' }).click()
  const maxInput = page.getByRole('textbox', { name: 'Max' })
  await maxInput.fill('9')
  await maxInput.press('Enter')
  await expect(blocker).toHaveText(
    'The legend could not be loaded. Change the colour range to try again.',
  )
  await expect(add).toBeDisabled()

  // The range from before, of which the legend is still there
  await maxInput.fill('2')
  await maxInput.press('Enter')
  await expect(add).toBeEnabled()
})

for (const request of ['GetMap', 'GetLegendGraphic']) {
  test(`says that the ${request} of streamlines failed`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 480, height: 480 })
    const held = createHold()
    await mockFewsEndpoints(page, [], held)
    const { dialog, nodeField, blocker, add } = await openDialog(page, mount)
    await expect(add).toBeEnabled()
    held.fail(
      (query) =>
        query.get('request') === request && query.get('layers') === 'drift',
    )
    await nodeField.fill('Surface drift')
    await page.getByRole('option', { name: 'Surface drift' }).click()
    await expect(blocker).toHaveText(FAILED)
    await expect(add).toBeDisabled()

    held.fail()
    await dialog.getByRole('button', { name: 'Previous time step' }).click()
    await expect(add).toBeEnabled()
  })
}

test('says that the layer itself could not be loaded', async ({
  mount,
  page,
}) => {
  const held = createHold()
  await mockFewsEndpoints(page, [], held)
  const { nodeField, caption, blocker, add } = await openDialog(page, mount)
  await expect(add).toBeEnabled()
  held.fail((query) => query.get('layers') === 'north_level')
  await nodeField.fill('North Basin')
  await page.getByRole('option', { name: 'Water level · North Basin' }).click()
  await expect(blocker).toHaveText(FAILED)
  await expect(caption).toHaveCount(0)
  await expect(add).toBeDisabled()
})

test('leaves the search and the period for tasks of the page alone', async ({
  mount,
  page,
}) => {
  await mockFewsEndpoints(page)
  const { component, dialog, nodeField, add } = await openDialog(page, mount)
  const pageContext = component.getByTestId('page-context')
  const before = 'Harbour Entrance,2026-12-24T00:00:00Z,2026-12-26T00:00:00Z'
  await nodeField.fill('North Basin')
  await page.getByRole('option', { name: 'Water level · North Basin' }).click()
  await expect(add).toBeEnabled()
  await expect(pageContext).toHaveText(before)
  await add.click()
  await expect(dialog).toBeHidden()
  await expect(pageContext).toHaveText(before)
})

test('has the threshold levels with their icons and names in the picture, above the colours', async ({
  mount,
  page,
}) => {
  await mockFewsEndpoints(page)
  // The choice of the user for the map of the page is not for a picture
  await page.addInitScript(() => {
    // Not on the blank page before the gallery
    if (location.protocol === 'about:') return
    sessionStorage.setItem('weboc-map-threshold-key-v1.0.0', 'folded')
  })
  await page.route('**/test-fews/**/locations?*', (route) =>
    route.fulfill({
      json: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [4, 51.6] },
            properties: {
              locationId: 'quay',
              locationName: 'Quay',
              shortName: 'Quay',
              iconName: 'gauge.svg',
              thresholdSeverity: 2,
              thresholdIconName: 'warning.svg',
            },
          },
        ],
      },
    }),
  )
  let answerThresholds = () => {}
  const isAnswered = new Promise<void>((resolve) => {
    answerThresholds = resolve
  })
  await page.route('**/test-fews/**/topology/thresholds?*', async (route) => {
    await isAnswered
    return route.fulfill({
      json: {
        topologyNodes: [
          {
            id: 'south-level',
            levelThresholdWarningLevels: [
              {
                id: 'warning',
                name: 'Warning',
                severity: 2,
                icon: 'warning.svg',
              },
            ],
            levelThresholdCrossings: [
              {
                locationId: 'quay',
                parameterId: 'H',
                warningLevelId: 'warning',
                severity: 2,
              },
            ],
          },
        ],
      },
    })
  })
  await page.route('**/test-fews/**/*.svg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#12fe34"/></svg>',
    }),
  )
  const component = await mount(story, { initialNodeId: 'south-level' })
  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await component.getByRole('button', { name: 'Add screenshot' }).click()
  const dialog = page.getByRole('dialog', { name: 'Capture node screenshot' })
  const nodeField = dialog.getByRole('combobox', { name: 'Select node' })
  await nodeField.fill('South Basin')
  await page.getByRole('option', { name: 'Water level · South Basin' }).click()

  const legend = dialog.getByRole('figure', { name: 'Map legend' })
  await expect(legend.getByText('Threshold levels')).toBeVisible()
  // Not without the name of the level
  await expect(legend.getByText('Severity 2')).toBeVisible()
  await expect(legend.getByText('Current speed')).toBeVisible()
  const add = dialog.getByRole('button', { name: 'Add screenshot' })
  await expect(add).toHaveAccessibleDescription(
    'Waiting until the map shows the data of the caption.',
  )
  await expect(add).toBeDisabled()
  answerThresholds()
  await expect(add).toBeEnabled()
  await expect(legend.getByRole('listitem')).toHaveText(/Warning\s*·\s*1 loc\./)
  await expect(legend.getByText('Current speed')).toBeVisible()
  await expect(legend.getByRole('button')).toHaveCount(0)
  const area = await legend.evaluate((element) => {
    const map = element.closest('.preview')!.querySelector('canvas')!
    const [own, all] = [element, map].map((e) => e.getBoundingClientRect())
    return {
      left: (own.left - all.left) / all.width,
      top: (own.top - all.top) / all.height,
      width: own.width / all.width,
      height: own.height / all.height,
    }
  })

  await dialog.getByRole('button', { name: 'Add screenshot' }).click()
  await expect(dialog).toBeHidden()
  const image = component.locator('.tiptap img[data-report-screenshot]')
  await expect(image).toBeVisible()
  // The icon has a colour that nothing else on the map has
  const found = await image.evaluate(async (element, area) => {
    const picture = element as HTMLImageElement
    await picture.decode()
    const canvas = document.createElement('canvas')
    canvas.width = picture.naturalWidth
    canvas.height = picture.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(picture, 0, 0)
    const { data } = context.getImageData(
      area.left * canvas.width,
      area.top * canvas.height,
      area.width * canvas.width,
      area.height * canvas.height,
    )
    let icon = 0
    for (let i = 0; i < data.length; i += 4) {
      const isIcon =
        Math.abs(data[i] - 0x12) < 4 &&
        Math.abs(data[i + 1] - 0xfe) < 4 &&
        Math.abs(data[i + 2] - 0x34) < 4
      if (isIcon) icon += 1
    }
    return icon
  }, area)
  expect(found).toBeGreaterThan(100)
})
