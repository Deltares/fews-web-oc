import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/MapState/Default'

interface StoryService {
  requests: { request: string; time: string | null; taskRun: string | null }[]
  maps: MapLibreMap[]
  chosenRun?: Record<string, unknown>
  release: () => void
}
type Mount = (id: string, props?: object) => Promise<unknown>
type StoryWindow = Window & { storyService: StoryService }

const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()
const line = (page: Page) => page.getByTestId('data-info')
const plate = (page: Page) => page.getByTestId('map-run')
const legend = (page: Page) => page.getByTestId('legend-run')
const slider = (page: Page) =>
  page.getByRole('slider', { name: 'Selected time' })
const follow = (page: Page) =>
  page.getByRole('button', { name: 'Follow current time' })
const showCurrent = (page: Page) =>
  page.getByRole('button', { name: 'Show current run' })

const getPictures = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as StoryWindow).storyService.requests.filter(
      ({ request }) => request === 'GetMap',
    ),
  )
const getLastPicture = async (page: Page) => {
  const last = (await getPictures(page)).at(-1)
  return `${last?.taskRun} ${last?.time}`
}
const setRun = (page: Page, run: Record<string, unknown>) =>
  page.evaluate((run) => {
    const service = (window as unknown as StoryWindow).storyService
    service.chosenRun = { ...service.chosenRun, ...run }
  }, run)

async function open(mount: Mount, page: Page, props: object = {}) {
  await mount(story, { width: 1000, height: 480, ...props })
  await expect.poll(async () => (await getPictures(page)).length).toBe(1)
}
/** An older run, chosen as in the list of the side panel */
async function chooseOlderRun(mount: Mount, page: Page, props: object = {}) {
  await open(mount, page, { runs: 'older', ...props })
  await press(page, 'Choose a run')
  await expect.poll(() => getLastPicture(page)).toMatch(/^chosen /)
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 })
  await page.clock.install({ time: new Date('2026-12-26T10:10:00Z') })
})

// The times are those of the layer, not those that the run has made
test('the user can reach a time outside the output of a chosen run', async ({
  mount,
  page,
}) => {
  await open(mount, page)
  await press(page, 'Choose a run')
  await slider(page).press('End')
  await expect
    .poll(() => getLastPicture(page))
    .toBe('chosen 2026-12-26T23:00:00.000Z')
})

test('says in words that the map does not show the current run', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await expect(line(page)).toHaveText('T0 00:00 · 10 h old')
  await expect(plate(page)).toBeHidden()
  await expect(legend(page)).toBeHidden()

  await press(page, 'Choose a run')
  await expect(line(page)).toHaveText(
    'Non-current · T0 25 Dec 00:00 · 34 h old',
  )
  await expect(legend(page)).toHaveText('Non-current · T0 25 Dec 00:00')
  await expect(plate(page)).toContainText(
    'Not the current run · Reach model · T0 25 Dec 00:00',
    { useInnerText: true },
  )
  await expect(plate(page)).toContainText('34 h old')
  await expect(showCurrent(page)).toBeVisible()
  // The age changes by itself and is not announced each time
  const said = plate(page).locator('[aria-live="polite"]').first()
  await expect(said).toContainText('Not the current run')
  await expect(said).not.toContainText('old')
  // The word and the icon are of a warning, without a tint on the map
  await expect(plate(page).locator('.mdi-alert').first()).toBeAttached()
  await expectNoticeReadable(page)
})

test('goes back to the current run, and follows the time again', async ({
  mount,
  page,
}) => {
  await chooseOlderRun(mount, page)
  await expect(follow(page)).toHaveAttribute('aria-pressed', 'false')
  await showCurrent(page).click()
  await expect(plate(page)).toBeHidden()
  await expect(legend(page)).toBeHidden()
  await expect(line(page)).toHaveText('T0 00:00 · 10 h old')
  await expect(follow(page)).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => getLastPicture(page)).toMatch(/^null /)
})

test('leaves following off when the user had switched it off', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await follow(page).click()
  await expect(follow(page)).toHaveAttribute('aria-pressed', 'false')
  await press(page, 'Choose a run')
  await showCurrent(page).click()
  await expect(plate(page)).toBeHidden()
  await expect(follow(page)).toHaveAttribute('aria-pressed', 'false')
})

test('keeps a time that the user chose for the old run', async ({
  mount,
  page,
}) => {
  await chooseOlderRun(mount, page)
  await slider(page).press('ArrowLeft')
  const chosen = await slider(page).getAttribute('aria-valuetext')
  await showCurrent(page).click()
  await expect(plate(page)).toBeHidden()
  await expect(follow(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(slider(page)).toHaveAttribute('aria-valuetext', chosen!)
})

test('says what the picture on the map is of, while the next one loads', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await press(page, 'Pictures wait')
  await press(page, 'Choose a run')
  await expect.poll(() => getLastPicture(page)).toMatch(/^chosen /)
  await expect(page.getByTestId('map-status')).toContainText('Loading')
  await expect(line(page)).toHaveText('T0 00:00 · 10 h old')
  await expect(plate(page)).toBeHidden()
  await press(page, 'Answer now')
  await expect(plate(page)).toBeVisible()

  await showCurrent(page).click()
  await expect.poll(() => getLastPicture(page)).toMatch(/^null /)
  await expect(plate(page)).toBeVisible()
  await expect(line(page)).toContainText('Non-current')
  // The current run is asked for already
  await expect(showCurrent(page)).toBeHidden()
  await press(page, 'Answer now')
  await expect(plate(page)).toBeHidden()
})

test('claims nothing while the task run is not known', async ({
  mount,
  page,
}) => {
  await open(mount, page)
  await press(page, 'Choose a run')
  await expect.poll(() => getLastPicture(page)).toMatch(/^chosen /)
  await expect(line(page)).toHaveText('T0 26 Dec 03:00 · 7 h old')
  await expect(plate(page)).toBeHidden()
  await expect(legend(page)).toBeHidden()
})

test('notices that a chosen run is no longer the current one', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await setRun(page, { current: true })
  await press(page, 'Choose a run')
  await expect.poll(() => getLastPicture(page)).toMatch(/^chosen /)
  await expect(line(page)).toHaveText('T0 00:00 · 10 h old')
  await expect(plate(page)).toBeHidden()
  await setRun(page, { current: false })
  await press(page, 'Refresh')
  await expect(plate(page)).toBeVisible()
  await expect(line(page)).toContainText('Non-current')
})

test('names a what-if beside the forecast', async ({ mount, page }) => {
  await open(mount, page, { runs: 'whatIf' })
  await press(page, 'Choose a run')
  await expect(line(page)).toHaveText(
    'What-if · Spill at the weir · T0 25 Dec 00:00 · 34 h old',
  )
  await expect(plate(page)).toContainText(
    'What-if · Spill at the weir · T0 25 Dec 00:00',
    { useInnerText: true },
  )
  await expect(legend(page)).toContainText(
    'What-if · Spill at the weir · T0 25 Dec 00:00',
  )
  await expect(showCurrent(page)).toBeVisible()
})

test('shortens a long description', async ({ mount, page }) => {
  await open(mount, page, { runs: 'whatIf' })
  const description =
    'Spill at the weir with all gates closed during the first six hours'
  await setRun(page, { description })
  await press(page, 'Choose a run')
  await expect(plate(page)).toContainText(
    'Spill at the weir with all gates closed during…',
  )
  await expect(plate(page)).not.toContainText('first six hours')
})

test('takes the name of the template without a description', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'whatIf' })
  await setRun(page, { description: '' })
  await press(page, 'Choose a run')
  await expect(line(page)).toContainText('What-if · Spill template · T0')
})

test('does not warn where there are only scenarios', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'scenarios' })
  // The current one as well
  await expect(line(page)).toHaveText(
    'What-if · Spill at the weir · T0 26 Dec 00:00 · 10 h old',
  )
  await expect(legend(page)).toContainText('What-if')
  await expect(plate(page)).toBeHidden()
  await expect(legend(page).locator('.mdi-alert')).toHaveCount(0)

  await press(page, 'Choose a run')
  await expect(line(page)).toContainText('T0 25 Dec 00:00')
  await expect(line(page)).toContainText('What-if')
  await expect(plate(page)).toBeHidden()
  await expect(line(page).locator('.mdi-alert')).toHaveCount(0)
})

test('says when the run has no picture for this time', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await setRun(page, {
    outputStartTime: '2026-12-26T03:00:00Z',
    outputEndTime: '2026-12-26T12:00:00Z',
  })
  await press(page, 'Choose a run')
  await expect(line(page)).toContainText('Non-current')
  const outside = page.getByTestId(/^rail-outside-/)
  await expect(outside).toHaveCount(2)

  // Still reachable
  await slider(page).press('End')
  await expect
    .poll(() => getLastPicture(page))
    .toBe('chosen 2026-12-26T23:00:00.000Z')
  await expect(line(page)).toHaveText('No picture: this run ends 26 Dec 12:00')
  await expect(plate(page)).toContainText(
    'No picture for 26 Dec 23:00: this run ends 26 Dec 12:00',
  )
  await slider(page).press('Home')
  await expect(line(page)).toHaveText(
    'No picture: this run starts 26 Dec 03:00',
  )
  // Nothing is claimed within the output
  for (let step = 0; step < 3; step++) await slider(page).press('ArrowRight')
  await expect(line(page)).toContainText('Non-current')
  await expect(plate(page)).not.toContainText('No picture')

  await showCurrent(page).click()
  await expect(outside).toHaveCount(0)
})

test('announces a missing picture where there is no plate', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await setRun(page, {
    current: true,
    outputEndTime: '2026-12-26T12:00:00Z',
  })
  await press(page, 'Choose a run')
  await slider(page).press('End')
  await expect(line(page)).toContainText('No picture')
  await expect(plate(page)).toBeHidden()
  await expect(
    page.locator('.slider-data-info [aria-live="polite"]'),
  ).toHaveText('No picture: this run ends 26 Dec 12:00')
})

test('claims no missing picture for a layer the run did not make', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await setRun(page, {
    outputEndTime: '2026-12-26T12:00:00Z',
    topologyAssociations: { layerIds: ['snow'] },
  })
  await press(page, 'Choose a run')
  await slider(page).press('End')
  await expect
    .poll(() => getLastPicture(page))
    .toBe('chosen 2026-12-26T23:00:00.000Z')
  await expect(line(page)).toContainText('Non-current')
  await expect(page.getByTestId(/^rail-outside-/)).toHaveCount(0)
})

test('tells the run of picture B while that is shown', async ({
  mount,
  page,
}) => {
  await chooseOlderRun(mount, page, { hasLayerControls: true })
  // The picture of the older run is on the map, so that B is of it
  await expect(legend(page)).toContainText('Non-current')
  await page.getByTestId('keep-picture').first().click()
  await expect(page.getByTestId('flip-picture')).toHaveAccessibleName(
    /^Same as B/,
  )
  await showCurrent(page).click()
  await expect(plate(page)).toBeHidden()
  await page.getByTestId('flip-picture').click()
  await expect(plate(page)).toContainText('Not the current run')
  await expect(line(page)).toContainText('B: Non-current')
  await expect(legend(page)).toContainText('B: Non-current')
  // The map behind it has the current run already
  await expect(showCurrent(page)).toBeHidden()
  await page.getByTestId('flip-picture').click()
  await expect(plate(page)).toBeHidden()
})

test('tells that a kept picture is of a run that is replaced', async ({
  mount,
  page,
}) => {
  await open(mount, page, { hasLayerControls: true })
  await page.getByTestId('keep-picture').first().click()
  await press(page, 'Next time step')
  await expect.poll(async () => (await getPictures(page)).length).toBe(3)
  // FEWS tells that it still has the run of B, after which B can stay
  await press(page, 'Refresh')
  await expect.poll(async () => (await getPictures(page)).length).toBe(4)
  await press(page, 'Newer run')
  await expect(line(page)).toContainText('T0 06:00')
  await expect(plate(page)).toBeHidden()
  await page.getByTestId('flip-picture').click()
  await expect(plate(page)).toContainText('Not the current run · T0 26 Dec')
  await expect(line(page)).toContainText('B: Non-current')
})

test('says it over moving lines as well', async ({ mount, page }) => {
  await mount(story, { layer: 'wind', runs: 'older', width: 1000 })
  await expect(line(page)).toContainText('T0')
  await press(page, 'Choose a run')
  await expect(plate(page)).toContainText('Not the current run')
  await expect(line(page)).toContainText('Non-current')
  await showCurrent(page).click()
  await expect(plate(page)).toBeHidden()
  await expect(line(page)).not.toContainText('Non-current')
})

test('says in the list of runs which are not current', async ({
  mount,
  page,
}) => {
  await chooseOlderRun(mount, page)
  const select = page.getByRole('button', { name: 'Select task run' })
  await expect(select).toHaveAccessibleDescription('Non-current')
  await select.click()
  await expect(page.getByRole('button', { name: /Non-current/ })).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 760 }, hasTouch: true })

  test('keeps a plate, short, clear of the controls', async ({
    mount,
    page,
  }) => {
    await chooseOlderRun(mount, page, { width: 358, height: 600 })
    await expect(plate(page)).toContainText('Not current · T0 25 Dec 00:00', {
      useInnerText: true,
    })
    await expect(legend(page)).toContainText('Non-current · T0 25 Dec 00:00')
    await expectPlateApart(page)
  })
})

test('stays within the map with text of twice the size', async ({
  mount,
  page,
}) => {
  await chooseOlderRun(mount, page, { width: 800, height: 700 })
  // Twice the text size of the browser; all sizes of text are in rem
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
  await expect(plate(page)).toBeVisible()
  await expectPlateApart(page)
})

test('is readable in the dark theme', async ({ mount, page }) => {
  await chooseOlderRun(mount, page, { theme: 'dark' })
  await expect(plate(page)).toBeVisible()
  await expectNoticeReadable(page)
})

async function expectNoticeReadable(page: Page) {
  for (const selector of [
    '[data-testid="map-run"]',
    '[data-testid="legend-run"]',
    '.spatial-display__slider',
  ]) {
    await expectNoViolations(page, selector)
  }
}

/** The plate is within the map and covers no control */
async function expectPlateApart(page: Page) {
  const host = (await page.getByTestId('map-host').boundingBox())!
  const box = (await plate(page).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(host.x)
  expect(box.x + box.width).toBeLessThanOrEqual(host.x + host.width)
  for (const selector of [
    '.mapcomponent__controls-container fieldset',
    '.maplibregl-ctrl-top-right .maplibregl-ctrl',
    '.spatial-display__slider',
  ]) {
    for (const control of await page.locator(selector).all()) {
      const other = await control.boundingBox()
      if (!other) continue
      const isApart =
        other.x + other.width <= box.x ||
        other.x >= box.x + box.width ||
        other.y + other.height <= box.y ||
        other.y >= box.y + box.height
      expect(isApart, selector).toBe(true)
    }
  }
}
