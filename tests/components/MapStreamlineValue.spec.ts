import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'
import { createVelocityTiff } from './velocityTiff'

const story = 'spatialdisplay/MapState/Default'

interface StoryService {
  requests: { request: string }[]
  maps: MapLibreMap[]
  valueQueries: Record<string, string>[]
  velocities?: BodyInit
  unit: string
}
type StoryWindow = Window & { storyService: StoryService }
type Mount = (
  story: string,
  props?: Record<string, unknown>,
) => Promise<unknown>

const readout = (page: Page) =>
  page.getByRole('region', { name: 'Value at a point' })
const value = (page: Page) => page.getByTestId('point-value')
const mark = (page: Page) => page.getByTestId('scale-mark')
const spoken = (page: Page) => page.locator('[aria-live="polite"].tw\\:sr-only')
const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()
const nextStep = (page: Page) => press(page, 'Next time step')
const getService = <T>(page: Page, get: (service: StoryService) => T) =>
  page.evaluate(`(${get.toString()})(window.storyService)`) as Promise<
    Awaited<T>
  >

/** What FEWS would answer for the velocities of the whole picture */
const setVelocities = (page: Page, red: number, green: number) =>
  page.evaluate(
    (bytes) => {
      const { storyService } = window as unknown as StoryWindow
      storyService.velocities = new Uint8Array(bytes)
    },
    [...createVelocityTiff(red, green)],
  )

/** Small, as the lines are drawn without a graphics card */
async function open(page: Page, mount: Mount, layer = 'Wind') {
  await page.setViewportSize({ width: 390, height: 640 })
  await mount(story, { height: 420 })
  await expect(page.getByRole('figure', { name: 'Map legend' })).toBeVisible()
  await setVelocities(page, 200, 200)
  await press(page, `Layer ${layer}`)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const [map] = (window as unknown as StoryWindow).storyService.maps
        const id = map.getLayersOrder().find((id) => {
          return map.getLayer(id)?.type === 'custom'
        })
        const layer = id ? (map.getLayer(id) as never) : undefined
        return !!(
          layer as { implementation: { boundingBoxWMS: unknown } } | undefined
        )?.implementation.boundingBoxWMS
      }),
    )
    .toBe(true)
  await page.waitForTimeout(500)
}

const clickMap = (page: Page, x = 200, y = 180) =>
  page
    .getByRole('region', { name: 'Map', exact: true })
    .click({ position: { x, y } })

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-26T10:10:00Z') })
})

test('a click reads speed and direction from the picture, without a request', async ({
  mount,
  page,
}) => {
  await open(page, mount)
  await clickMap(page)
  await expect(value(page)).toHaveText('0.80 m/s · towards 45° NE')
  await expect(readout(page)).toContainText(/at 26 Dec, \d\d:00/)
  await expect(mark(page)).toBeVisible()
  await expect(page.getByTestId('map-point')).toBeVisible()
  await expect(spoken(page)).toHaveText(/^0.80 m\/s · towards 45° NE, at /)
  expect(await getService(page, (s) => s.valueQueries)).toEqual([])
  await expectNoViolations(page, '.map-legend')

  await press(page, 'Open chart')
  await expect(page.getByTestId('chart')).toHaveText(/^\d+\.\d+,\d+\.\d+$/)
  await press(page, 'Close value')
  await expect(readout(page)).toHaveCount(0)
})

test('follows each picture, and shows nothing while one loads', async ({
  mount,
  page,
}) => {
  await open(page, mount)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  const time = await readout(page)
    .locator('.point-readout__details')
    .innerText()

  await press(page, 'Pictures wait')
  await setVelocities(page, 0, 128)
  await nextStep(page)
  await expect(value(page)).toHaveText('…')
  await expect(mark(page)).toHaveCount(0)
  await press(page, 'Answer now')
  await expect(value(page)).toHaveText('1.00 m/s · towards 270° W')
  await expect(readout(page).locator('.point-readout__details')).not.toHaveText(
    time,
  )

  await press(page, 'Pictures come')
  await setVelocities(page, 255, 255)
  await nextStep(page)
  await expect(value(page)).toHaveText('No value here')
  await setVelocities(page, 128, 128)
  await nextStep(page)
  await expect(value(page)).toHaveText('0.01 m/s')
  expect(await getService(page, (s) => s.valueQueries)).toEqual([])
})

test('has no value after a picture that failed', async ({ mount, page }) => {
  await open(page, mount)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  await press(page, 'Pictures fail')
  await nextStep(page)
  await expect(value(page)).toHaveText('Picture not loaded')
  await expect(mark(page)).toHaveCount(0)
  await press(page, 'Pictures come')
  await press(page, 'Retry')
  await expect(value(page)).toContainText('0.80')
})

test('keeps the point when the lines make way for the colours', async ({
  mount,
  page,
}) => {
  await open(page, mount)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  await press(page, 'Draw Colours')
  await expect(value(page)).toHaveText('5 mm')
  expect(await getService(page, (s) => s.valueQueries)).toHaveLength(1)
  await press(page, 'Draw Lines')
  await expect(value(page)).toHaveText('0.80 m/s · towards 45° NE')
  expect(await getService(page, (s) => s.valueQueries)).toHaveLength(1)
})

test('gives only the direction of wave crests', async ({ mount, page }) => {
  await open(page, mount, 'Waves')
  await clickMap(page)
  await expect(value(page)).toHaveText('towards 45° NE')
  await expect(mark(page)).toHaveCount(0)
})

test('takes the speed of a layer with a direction and a speed', async ({
  mount,
  page,
}) => {
  await mount(story, { layer: 'arrows' })
  await expect(page.getByRole('figure', { name: 'Map legend' })).toBeVisible()
  await page.waitForTimeout(1000)
  await page
    .getByRole('region', { name: 'Map', exact: true })
    .click({ position: { x: 500, y: 200 } })
  await expect(value(page)).toHaveText('5 mm')
})
