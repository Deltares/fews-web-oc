import { test, expect as baseExpect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'
import { createVelocityTiff } from './velocityTiff'

const story = 'spatialdisplay/MapState/Default'
// The lines are drawn without a graphics card, which is slow on a busy machine
const expect = baseExpect.configure({ timeout: 20_000 })
test.describe.configure({ timeout: 90_000 })

interface StoryService {
  requests: { request: string }[]
  maps: MapLibreMap[]
  valueQueries: Record<string, string>[]
  velocities?: BodyInit
  otherVelocities?: BodyInit
  velocityQueries: Record<string, string>[]
  visualiserRequests: number
  release: () => void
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

/** Those in system units, or of a task run: 1 m/s to the west */
const setOtherVelocities = (page: Page) =>
  page.evaluate(
    (bytes) => {
      const { storyService } = window as unknown as StoryWindow
      storyService.otherVelocities = new Uint8Array(bytes)
    },
    [...createVelocityTiff(0, 128)],
  )
const getVelocityQueries = (page: Page) =>
  getService(page, (s) => s.velocityQueries)
const release = (page: Page) => press(page, 'Answer now')
const hasLines = (page: Page) =>
  expect
    .poll(
      () =>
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
      { timeout: 30_000 },
    )
    .toBe(true)
/** When a click on the map picks a point */
const canPick = (page: Page) =>
  expect(
    page.getByRole('region', { name: 'Map', exact: true }),
  ).toHaveAccessibleDescription('Enter reads the value here', {
    timeout: 30_000,
  })

/** Small, as the lines are drawn without a graphics card */
async function open(page: Page, mount: Mount, layer = 'Wind') {
  await page.setViewportSize({ width: 390, height: 640 })
  await mount(story, { height: 420 })
  await expect(page.getByRole('figure', { name: 'Map legend' })).toBeVisible()
  await setVelocities(page, 200, 200)
  await press(page, `Layer ${layer}`)
  await hasLines(page)
  await canPick(page)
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

test('has no value of a choice that was made while the lines started', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 640 })
  await mount(story, { height: 420 })
  await expect(page.getByRole('figure', { name: 'Map legend' })).toBeVisible()
  await setVelocities(page, 200, 200)
  await setOtherVelocities(page)
  await press(page, 'Visualiser waits')
  await press(page, 'Layer Wind')
  await canPick(page)
  await clickMap(page)
  // The layer of the lines has started, with display units
  await expect.poll(() => getService(page, (s) => s.visualiserRequests)).toBe(1)
  await press(page, 'System units')
  await press(page, 'Pictures wait')
  // By hand, so that the first request goes before the choice is passed on,
  // which the map tries every 50 ms. On a busy machine that could come first
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
  await page.clock.runFor(50)
  await release(page)
  await expect
    .poll(async () => {
      await page.clock.runFor(1)
      return (await getVelocityQueries(page)).length
    })
    .toBe(1)
  await page.clock.resume()
  await release(page)
  await expect.poll(async () => (await getVelocityQueries(page)).length).toBe(2)
  const queries = await getVelocityQueries(page)
  expect(queries.map((query) => query.useDisplayUnits)).toEqual([
    'true',
    'false',
  ])
  // Which the static layer sends too
  expect(queries[0].elevation).toBe('0')
  await expect(value(page)).toHaveText('…')
  await release(page)
  await expect(value(page)).toHaveText('1.00 m/s · towards 270° W')
})

test('has no value of a choice that was made while the map moved', async ({
  mount,
  page,
}) => {
  await open(page, mount)
  await setOtherVelocities(page)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  // What is asked after the move waits, however long the move takes
  await press(page, 'Pictures wait')
  await page.evaluate(() => {
    const [map] = (window as unknown as StoryWindow).storyService.maps
    map.panBy([40, 0], { duration: 8000, essential: true })
  })
  await press(page, 'System units')
  await expect(value(page)).toHaveText('…')
  await expect
    .poll(async () => (await getVelocityQueries(page)).at(-1)?.useDisplayUnits)
    .toBe('false')
  await expect(value(page)).toHaveText('…')
  await release(page)
  await expect(value(page)).toHaveText('1.00 m/s · towards 270° W')
})

test('reads the lines of the chosen task run', async ({ mount, page }) => {
  await open(page, mount)
  await setOtherVelocities(page)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  await press(page, 'Task run')
  await expect(value(page)).toHaveText('1.00 m/s · towards 270° W', {
    timeout: 30_000,
  })
  expect((await getVelocityQueries(page)).at(-1)?.taskRunId).toBe('run-1')
})

test('keeps the value and its time while the next picture loads in play', async ({
  mount,
  page,
}) => {
  await open(page, mount)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  const details = readout(page).locator('.point-readout__details')
  const time = await details.innerText()
  await press(page, 'Pictures wait')
  await setVelocities(page, 0, 128)
  await press(page, 'Play')
  await page.waitForTimeout(2500)
  await expect(value(page)).toContainText('0.80')
  await expect(details).toHaveText(time)
  await release(page)
  await expect(value(page)).toContainText('1.00')
  await expect(details).not.toHaveText(time)
})

test('keeps lines without levels at the level that a group shares', async ({
  mount,
  page,
}) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await open(page, mount)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  const details = readout(page).locator('.point-readout__details')
  const time = await details.innerText()

  await press(page, 'Level of the group')
  // Longer than the map waits before it asks for another level
  await page.waitForTimeout(1000)
  await expect(value(page)).toContainText('0.80')
  await setVelocities(page, 0, 128)
  await nextStep(page)
  await expect(value(page)).toHaveText('1.00 m/s · towards 270° W')
  await expect(details).not.toHaveText(time)
  await hasLines(page)
  expect(errors.filter((text) => /streamline layer/.test(text))).toEqual([])
})

/** The capabilities are renewed with these levels */
async function getLevels(page: Page, levels: 'Levels' | 'Levels up to 10') {
  await setOtherVelocities(page)
  await press(page, levels)
  await press(page, 'Refresh')
  // The visualiser reads the levels at its start, so it starts anew
  await expect.poll(() => getService(page, (s) => s.visualiserRequests)).toBe(2)
  await hasLines(page)
}

test('reads the lines of a level that the layer gets later', async ({
  mount,
  page,
}) => {
  await open(page, mount)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  await getLevels(page, 'Levels')
  await expect(value(page)).toContainText('0.80')

  // The same levels once more make no new layer
  await press(page, 'Refresh')
  await page.waitForTimeout(1000)
  expect(await getService(page, (s) => s.visualiserRequests)).toBe(2)

  await press(page, 'Level of the group')
  await expect(value(page)).toHaveText('1.00 m/s · towards 270° W')
  expect((await getVelocityQueries(page)).at(-1)?.elevation).toBe('5')
})

test('has no value of another level when the layer has one bound', async ({
  mount,
  page,
}) => {
  await open(page, mount)
  await clickMap(page)
  await expect(value(page)).toContainText('0.80')
  await getLevels(page, 'Levels up to 10')
  await expect(value(page)).toContainText('0.80')

  // The visualiser refuses a level without both bounds
  await press(page, 'Level of the group')
  await expect(value(page)).toHaveText('Picture not loaded')
})
