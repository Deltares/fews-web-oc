import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/MapState/Default'

interface StoryService {
  requests: {
    request: string
    time: string | null
    aggregation: string | null
    member: string | null
    taskRun: string | null
  }[]
  maps: MapLibreMap[]
  release: () => void
  runQueries: object[]
  runStart?: string
  chosenStart: string
}
type StoryWindow = Window & { storyService: StoryService }
type Mount = (id: string, props?: object) => Promise<unknown>

const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()
const nextStep = (page: Page) => press(page, 'Next time step')
const keep = (page: Page) => page.getByTestId('keep-picture').first()
const flip = (page: Page) => page.getByTestId('flip-picture')
const title = (page: Page) => page.getByTestId('kept-title')
const line = (page: Page) => page.getByTestId('map-status')
const spoken = (page: Page) => page.getByTestId('flip-spoken')

const getPictures = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as StoryWindow).storyService.requests.filter(
      ({ request }) => request === 'GetMap',
    ),
  )
const count = async (page: Page) => (await getPictures(page)).length

/** How the map draws the two pictures: A and B */
const getOpacities = (page: Page, index = 0) =>
  page.evaluate((index) => {
    const map = (window as unknown as StoryWindow).storyService.maps[index]
    return ['weboc-layer-wms', 'weboc-layer-wms::kept'].map((id) =>
      map?.getLayer(id)
        ? map.getPaintProperty(id, 'raster-opacity')
        : undefined,
    )
  }, index)
const showsA = (page: Page) =>
  expect.poll(() => getOpacities(page)).toEqual([1, 0])
const showsB = (page: Page) =>
  expect.poll(() => getOpacities(page)).toEqual([0, 1])
const pan = (page: Page) =>
  page.evaluate(() => {
    const [map] = (window as unknown as StoryWindow).storyService.maps
    map.jumpTo({ center: [5.2, 51.9] })
  })

const isOfB = ({ time }: { time: string | null }) =>
  time?.slice(11, 13) === '10'

async function open(mount: Mount, page: Page, props = {}) {
  await mount(story, { hasLayerControls: true, ...props })
  await expect.poll(async () => (await getOpacities(page))[0]).toBe(1)
  await expect(line(page)).toBeHidden()
  await expect.poll(() => count(page)).toBe(1)
}
/** B is the picture of 10:00, and A an hour later */
async function compare(mount: Mount, page: Page, props = {}) {
  await open(mount, page, props)
  await keep(page).click()
  await expect(flip(page)).toHaveAccessibleName(/^Same as B: 26 Dec.*\d\d:00$/)
  await nextStep(page)
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B: 26 Dec.* 10:00$/)
  await expect(flip(page)).toBeEnabled()
  await expect.poll(() => count(page)).toBe(3)
  await showsA(page)
}
async function hold(page: Page) {
  await flip(page).hover()
  await page.mouse.down()
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 })
  await page.clock.install({ time: new Date('2026-12-26T10:10:00Z') })
})

test('shows B while the button is held, without a request', async ({
  mount,
  page,
}) => {
  await compare(mount, page)
  const slider = page.locator('.datetime-slider__date-time')
  await expect(slider).toContainText('11:00')
  await hold(page)
  await showsB(page)
  await expect(title(page)).toHaveText(/^B\s+26 Dec.* 10:00$/)
  await expect(spoken(page)).toHaveText(/^B is shown: .*10:00$/)
  await expect(flip(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(slider).toContainText('11:00')
  await expect(page.getByTestId('slider-side')).toHaveText('A')
  await page.waitForTimeout(400)
  await page.mouse.up()
  await showsA(page)
  await expect(title(page)).toBeHidden()
  await expect(spoken(page)).toHaveText('A is shown')
  expect(await count(page)).toBe(3)
})

test('a short press keeps B on until the next one', async ({ mount, page }) => {
  await compare(mount, page)
  await flip(page).click()
  await showsB(page)
  // The user can go on with the time, without another picture on the map
  await nextStep(page)
  await expect.poll(() => count(page)).toBe(4)
  await showsB(page)
  await flip(page).click()
  await showsA(page)
})

test('works with the keyboard', async ({ mount, page }) => {
  await compare(mount, page)
  await flip(page).focus()
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key)
    await showsB(page)
    await page.keyboard.press(key)
    await showsA(page)
    await page.keyboard.down(key)
    await showsB(page)
    await page.waitForTimeout(400)
    await page.keyboard.up(key)
    await showsA(page)
  }
  await page.keyboard.press('Enter')
  await showsB(page)
  await page.keyboard.press('Escape')
  await showsA(page)

  // The shortcut, with the focus on the map
  await page.locator('.maplibregl-canvas').focus()
  await page.keyboard.down('b')
  await showsB(page)
  await page.waitForTimeout(400)
  await page.keyboard.up('b')
  await showsA(page)
  await page.keyboard.press('b')
  await showsB(page)
})

test('lets go when it cannot know of the end', async ({ mount, page }) => {
  await compare(mount, page)
  for (const letGo of [
    () => page.evaluate(() => window.dispatchEvent(new Event('blur'))),
    () =>
      page.evaluate(() =>
        document.dispatchEvent(new Event('visibilitychange')),
      ),
    () => flip(page).dispatchEvent('pointercancel', { pointerId: 1 }),
    () => flip(page).blur(),
    () => page.keyboard.press('Escape'),
  ]) {
    await hold(page)
    await showsB(page)
    await letGo()
    await showsA(page)
    await page.mouse.up()
    await showsA(page)
  }
})

test('a screen reader can click it', async ({ mount, page }) => {
  await compare(mount, page)
  await flip(page).evaluate((button: HTMLElement) => button.click())
  await showsB(page)
  await flip(page).evaluate((button: HTMLElement) => button.click())
  await showsA(page)
})

test('a long press opens no menu', async ({ mount, page }) => {
  await compare(mount, page)
  const isStopped = await flip(page).evaluate(
    (button) =>
      !button.dispatchEvent(
        new MouseEvent('contextmenu', { cancelable: true }),
      ),
  )
  expect(isStopped).toBe(true)
})

test('waits for B, and says that it failed', async ({ mount, page }) => {
  await open(mount, page)
  await press(page, 'Pictures wait')
  await keep(page).click()
  await expect.poll(() => count(page)).toBe(2)
  await press(page, 'Pictures come')
  await nextStep(page)
  await expect(flip(page)).toHaveAccessibleName(/^B is loading: .*10:00$/)
  await expect(flip(page)).toHaveAttribute('aria-disabled', 'true')
  await flip(page).click({ force: true })
  await page.keyboard.press('b')
  expect(await getOpacities(page)).toEqual([1, 0])
  await press(page, 'Answer now')
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
  await showsA(page)

  await press(page, 'Pictures fail')
  await pan(page)
  await expect(flip(page)).toHaveAccessibleName(/^B not loaded: .*10:00$/)
  await expect.poll(async () => (await getOpacities(page))[1]).toBe(0)
  await press(page, 'Pictures come')
  await expect(spoken(page)).toHaveText(/^B not loaded/)
  const before = await count(page)
  await page
    .getByRole('group', { name: 'Compare with picture B' })
    .getByRole('button', { name: 'Retry' })
    .click()
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
  expect(await count(page)).toBe(before + 1)
})

test('goes back to A while the map moves, and asks once more', async ({
  mount,
  page,
}) => {
  await compare(mount, page)
  await flip(page).click()
  await showsB(page)
  await press(page, 'Pictures wait')
  await pan(page)
  await expect(flip(page)).toHaveAccessibleName(/^B is loading: .*10:00$/)
  await expect.poll(async () => (await getOpacities(page))[1]).toBe(0)
  await expect(title(page)).toBeHidden()
  await expect.poll(() => count(page)).toBe(5)
  await press(page, 'Answer now')
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
  await showsA(page)
  expect(await count(page)).toBe(5)
})

test('another period is for both', async ({ mount, page }) => {
  await compare(mount, page, { layer: 'sums' })
  await page.getByRole('combobox', { name: 'Accumulation' }).click()
  await page.getByRole('option', { name: '6 hours' }).click()
  await expect.poll(() => count(page)).toBe(5)
  const pictures = (await getPictures(page)).slice(-2)
  expect(pictures.map(({ aggregation }) => aggregation)).toEqual([
    '6 hours',
    '6 hours',
  ])
  expect(pictures.map(({ time }) => time?.slice(11, 13)).toSorted()).toEqual([
    '10',
    '11',
  ])
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B: .*10:00$/)
})

test('names the member, which is of each picture', async ({ mount, page }) => {
  await open(mount, page, { layer: 'members' })
  await keep(page).click()
  await page.getByRole('button', { name: /^member \S/i }).click()
  await page
    .getByRole('group', { name: 'Member' })
    .getByRole('button', { name: '2' })
    .click()
  await page.keyboard.press('Escape')
  await expect(flip(page)).toHaveAccessibleName(
    /^Hold for B: 26 Dec.* 10:00 · member 1$/,
  )
  await flip(page).click()
  await showsB(page)
  await expect(title(page)).toHaveText(/^B\s+26 Dec.*10:00 · member 1$/)
  // A of member 2 can be asked for after B is on the map
  await expect
    .poll(async () => (await getPictures(page)).map(({ member }) => member))
    .toEqual(['1', '1', '2'])
})

test('ends with another layer or moving lines, and says so', async ({
  mount,
  page,
}) => {
  await compare(mount, page)
  await press(page, 'Layer Snow')
  await expect(flip(page)).toHaveCount(0)
  await expect(line(page)).toHaveText('B is gone: it was of another layer')
  expect((await getOpacities(page))[1]).toBeUndefined()
  await expect(line(page)).toBeHidden({ timeout: 8000 })
  await press(page, 'Layer Wind')
  await expect(keep(page)).toHaveAttribute('aria-disabled', 'true')
  await expect(keep(page)).toHaveAttribute('title', /not while the lines move/)
})

test('is for a picture that is on the map', async ({ mount, page }) => {
  await open(mount, page)
  await press(page, 'Pictures fail')
  await nextStep(page)
  await expect(line(page)).toContainText('failed')
  await expect(keep(page)).toHaveAttribute('aria-disabled', 'true')
  await expect(keep(page)).toHaveAttribute('title', /no picture on the map/)
})

test('keeps another one, and stops', async ({ mount, page }) => {
  await compare(mount, page)
  await keep(page).click()
  await nextStep(page)
  await expect(flip(page)).toHaveAccessibleName(/11:00$/)
  await press(page, 'Stop comparing, remove B')
  await expect(flip(page)).toHaveCount(0)
  await expect(page.getByTestId('slider-side')).toHaveCount(0)
  await expect(page.locator('.maplibregl-canvas')).toBeFocused()
  await expect.poll(() => getOpacities(page)).toEqual([1, undefined])
})

test('asks nothing of B while it plays', async ({ mount, page }) => {
  await compare(mount, page)
  await press(page, 'Play')
  await expect.poll(() => count(page)).toBeGreaterThan(4)
  await hold(page)
  await showsB(page)
  await page.waitForTimeout(1200)
  await showsB(page)
  await page.mouse.up()
  await showsA(page)
  await pan(page)
  await expect(flip(page)).toHaveAccessibleName(/^B waits for a pause: /)
  expect((await getPictures(page)).filter(isOfB)).toHaveLength(2)
  await press(page, 'Pause')
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
  expect((await getPictures(page)).filter(isOfB)).toHaveLength(3)
})

test('asks for newer data of both, and keeps B on', async ({ mount, page }) => {
  await compare(mount, page)
  await flip(page).click()
  await showsB(page)
  await press(page, 'Newer data')
  await expect.poll(() => count(page)).toBe(5)
  await showsB(page)
  await expect(flip(page)).toHaveAttribute('aria-pressed', 'true')
})

test('has no value of A for B', async ({ mount, page }) => {
  await compare(mount, page)
  await page.locator('.maplibregl-canvas').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('point-value')).toHaveText(/5\.5\s+mm/)
  const legend = page.locator('.map-legend__plate')
  const before = await legend.boundingBox()
  await flip(page).click()
  await expect(page.getByTestId('point-value')).toHaveText('Not read for B')
  await expect(legend).not.toContainText('5.5')
  expect(await legend.boundingBox()).toEqual(before)
  await flip(page).click()
  await expect(page.getByTestId('point-value')).toHaveText(/5\.5\s+mm/)
})

test('a double click opens the chart once', async ({ mount, page }) => {
  await compare(mount, page)
  await page.locator('.maplibregl-canvas').dblclick({
    position: { x: 600, y: 200 },
  })
  await expect(page.getByTestId('chart')).toHaveText(/^[\d.]+,[\d.]+$/)
})

test('a linked map does not flip along', async ({ mount, page }) => {
  await mount(story, { hasLayerControls: true, maps: 2 })
  await expect.poll(async () => (await getOpacities(page, 1))[0]).toBe(1)
  await keep(page).click()
  await page.getByRole('button', { name: 'Next time step' }).first().click()
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
  await flip(page).click()
  await expect
    .poll(async () => [
      ...(await getOpacities(page, 0)),
      ...(await getOpacities(page, 1)),
    ])
    .toHaveLength(4)
  const both = [await getOpacities(page, 0), await getOpacities(page, 1)]
  expect(both).toContainEqual([0, 1])
  expect(both).toContainEqual([1, undefined])
})

for (const theme of ['light', 'dark']) {
  test(`on a phone the button is on the map (${theme})`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 760 })
    await open(mount, page, { density: 'touch', theme, height: 560 })
    await expect(keep(page)).toHaveCount(0)
    const layer = page.locator('[data-map-bar-layer] button').first()
    await layer.click()
    await keep(page).click()
    await expect(page.locator('[data-name="ui-popover"]:visible')).toHaveCount(
      0,
    )
    await nextStep(page)
    await expect(flip(page)).toHaveAccessibleName(/^Hold for B: .*10:00$/)
    await flip(page).click()
    await showsB(page)
    const boxes = await Promise.all(
      [
        page.locator('.map-controls-bar__row'),
        page.locator('.kept-picture'),
        page.locator('.map-legend__plate'),
        page.locator('.datetime-slider'),
      ].map((part) => part.boundingBox()),
    )
    for (const [index, box] of boxes.slice(1).entries()) {
      const above = boxes[index]!
      expect(above.y + above.height).toBeLessThanOrEqual(box!.y + 1)
    }
    expect(boxes[1]!.x + boxes[1]!.width).toBeLessThanOrEqual(390)
    expect(boxes[1]!.height).toBeGreaterThanOrEqual(44)
    await expectNoViolations(page, '.kept-picture')
    await expectNoViolations(page, '.map-status-line')
  })
}

test('keeps B of the former run, until it would have to be asked for', async ({
  mount,
  page,
}) => {
  await compare(mount, page)
  await press(page, 'Refresh')
  await expect.poll(() => count(page)).toBe(4)
  const asked = (await getPictures(page)).filter(isOfB).length
  await press(page, 'Newer run')
  await expect(flip(page)).toHaveAccessibleName(/10:00 · T0 00:00$/)
  await expect.poll(() => count(page)).toBe(5)
  expect((await getPictures(page)).filter(isOfB)).toHaveLength(asked)
  await press(page, 'Previous time step')
  // The same time of two runs is not the same picture
  await expect(flip(page)).toHaveAccessibleName(
    /^Hold for B: 26 Dec.*10:00 · T0 00:00$/,
  )
  await flip(page).click()
  await showsB(page)
  await expect(title(page)).toHaveText(/^B\s+26 Dec.*10:00 · T0 00:00$/)
  await expect(page.locator('.datetime-slider')).toContainText(
    'B: Non-current · T0 26 Dec 00:00',
  )

  await pan(page)
  await expect(line(page)).toHaveText('B is gone: there is a newer run')
  await expect(flip(page)).toHaveCount(0)
  await expect.poll(() => getOpacities(page)).toEqual([1, undefined])
})

test('asks for B of its own run, also after a newer one', async ({
  mount,
  page,
}) => {
  const getRunsOfB = async () =>
    (await getPictures(page)).filter(isOfB).map(({ taskRun }) => taskRun)
  await open(mount, page, { layer: 'members' })
  await keep(page).click()
  await expect.poll(async () => (await getRunsOfB()).at(-1)).toBe('run-00')
  await expect(flip(page)).toHaveAccessibleName(/^Same as B: 26 Dec.*10:00$/)
  await nextStep(page)
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B: 26 Dec.* 10:00$/)

  await press(page, 'Newer run')
  await expect(flip(page)).toHaveAccessibleName(/10:00 · T0 00:00$/)
  const asked = (await getRunsOfB()).length
  await pan(page)
  await expect.poll(async () => (await getRunsOfB()).length).toBe(asked + 1)
  expect((await getRunsOfB()).at(-1)).toBe('run-00')
  // The map itself goes on to newer runs
  const pictures = await getPictures(page)
  expect(pictures.filter((picture) => !isOfB(picture))).not.toHaveLength(0)
  for (const picture of pictures) {
    if (!isOfB(picture)) expect(picture.taskRun).toBeNull()
  }
  await flip(page).click()
  await showsB(page)
  // The made-up service no longer knows the former run: only its T0
  await expect(page.locator('.datetime-slider')).toContainText(
    'B: T0 26 Dec 00:00',
  )
  const runQueries = await page.evaluate(
    () => (window as unknown as StoryWindow).storyService.runQueries,
  )
  // Those by id are for what the map says about its run
  expect(runQueries.filter((query) => !('taskRunIds' in query))).toEqual([
    expect.objectContaining({ topologyNodeId: 'reach', onlyCurrent: 'true' }),
  ])
})

test('is not called the same after the map asked again', async ({
  mount,
  page,
}) => {
  await open(mount, page, { layer: 'model' })
  await keep(page).click()
  await expect
    .poll(async () => (await getPictures(page)).at(-1)?.taskRun)
    .toBe('run-00')
  await expect(flip(page)).toHaveAccessibleName(/^Same as B/)
  const asked = await count(page)
  await nextStep(page)
  await expect.poll(() => count(page)).toBe(asked + 1)
  await press(page, 'Previous time step')
  await expect.poll(() => count(page)).toBe(asked + 2)
  await expect(line(page)).toBeHidden()
  // A newer run can have come by now
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B: .*10:00$/)
})

test('has no highest value of newer data in the legend of B', async ({
  mount,
  page,
}) => {
  await open(mount, page, { layer: 'model' })
  const note = page.locator('.map-legend__note')
  await expect(note).toHaveText(/above 30/i)
  await keep(page).click()
  await expect
    .poll(async () => (await getPictures(page)).at(-1)?.taskRun)
    .toBe('run-00')
  await nextStep(page)
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
  await hold(page)
  await showsB(page)
  await expect(note).toHaveText(/above 30/i)
  await page.waitForTimeout(400)
  await page.mouse.up()

  const asked = await count(page)
  await press(page, 'Refresh')
  await expect.poll(() => count(page)).toBe(asked + 1)
  await expect(note).toHaveText(/above 30/i)
  await hold(page)
  await showsB(page)
  await expect(note).toHaveCount(0)
  await page.waitForTimeout(400)
  await page.mouse.up()
  await expect(note).toHaveText(/above 30/i)
})

test('ends when it has to be asked for and its run is not known', async ({
  mount,
  page,
}) => {
  await compare(mount, page)
  await press(page, 'Choose a run')
  await expect(flip(page)).toHaveAccessibleName(/T0 00:00/)
  const asked = (await getPictures(page)).filter(isOfB).length
  await flip(page).click()
  await showsB(page)
  await pan(page)
  await expect(line(page)).toHaveText('B is gone: its run is not known')
  await expect(flip(page)).toHaveCount(0)
  expect((await getPictures(page)).filter(isOfB)).toHaveLength(asked)
})

test('stays on when the map plays past the time of B', async ({
  mount,
  page,
}) => {
  await compare(mount, page)
  // Each press after the request of the one before, else that is left out
  await press(page, 'Previous time step')
  await expect.poll(() => count(page)).toBe(4)
  await press(page, 'Previous time step')
  await expect.poll(() => count(page)).toBe(5)
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
  await flip(page).click()
  await showsB(page)
  const slider = page.locator('.datetime-slider__date-time')
  await nextStep(page)
  await expect(slider).toContainText('10:00')
  await expect.poll(() => count(page)).toBe(6)
  await showsB(page)
  await nextStep(page)
  await expect(slider).toContainText('11:00')
  await showsB(page)
})

test('goes off when its button makes room for a tool', async ({
  mount,
  page,
}) => {
  await compare(mount, page)
  await flip(page).click()
  await showsB(page)
  await press(page, 'Pick a place')
  await expect(flip(page)).toHaveCount(0)
  await showsA(page)
  await press(page, 'Pick a place')
  await expect(flip(page)).toHaveAttribute('aria-pressed', 'false')
})

test('Escape on the map turns B off', async ({ mount, page }) => {
  await compare(mount, page)
  await flip(page).click()
  await showsB(page)
  await page.locator('.maplibregl-canvas').focus()
  await page.keyboard.press('Escape')
  await showsA(page)
})

test('a second finger does not end the hold', async ({ mount, page }) => {
  await compare(mount, page)
  await hold(page)
  await showsB(page)
  await page.waitForTimeout(400)
  for (const type of ['pointerup', 'pointercancel']) {
    await flip(page).dispatchEvent(type, { pointerId: 77 })
  }
  await showsB(page)
  await page.mouse.up()
  await showsA(page)
})

test('the sliding row stays as it is', async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 760 })
  await mount('spatialdisplay/SpatialDisplay/Phone', {
    density: 'touch',
    phoneControls: 'row',
  })
  const row = page.locator('.map-controls-bar__row')
  const layer = page.locator('[data-map-bar-layer] button').first()
  await expect(layer).toBeVisible()
  const before = await row.boundingBox()
  await layer.click()
  await expect(keep(page)).toBeEnabled()
  await keep(page).click()
  await expect(flip(page)).toHaveAccessibleName(/^Same as B: .*\d\d:00$/)
  expect(await row.boundingBox()).toEqual(before)
  const { y } = (await flip(page).boundingBox())!
  expect(y).toBeGreaterThan(before!.y + before!.height)
})

test('all states have a name and enough contrast', async ({ mount, page }) => {
  await mount('wms/KeptPictureControl/Matrix')
  await expect(flip(page).first()).toBeVisible()
  await expectNoViolations(page, '[data-testid="ui-matrix"]')
  // A long name takes a second line, not more room than there is
  for (const chip of await page.locator('.control-chip--container').all()) {
    expect((await chip.boundingBox())!.width).toBeLessThanOrEqual(380)
  }
})

const control = (page: Page) =>
  page.getByRole('group', { name: 'Compare with picture B' })
const host = (page: Page) => page.getByTestId('map-host')

const places = [
  { name: 'under the toolbar', width: 1200, props: { framed: true } },
  { name: 'under the controls', width: 1200, props: {} },
  { name: 'in a panel', width: 1200, props: { framed: true, width: 300 } },
  { name: 'in a panel, classic', width: 1200, props: { width: 300 } },
  { name: 'on a phone', width: 390, props: { density: 'touch', height: 560 } },
]
/** Keeps the picture, also where the button for it is in the sheet */
async function keepOn(page: Page, isPhone: boolean) {
  if (isPhone) {
    await page.locator('[data-map-bar-layer] button').first().click()
  }
  await keep(page).click()
}

for (const { name, width, props } of places) {
  test(`lies on the map ${name}, and moves nothing`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height: 760 })
    await open(mount, page, props)
    const bar = page.locator(
      'framed' in props
        ? '.spatial-map-header'
        : '.mapcomponent__controls-container',
    )
    const before = await bar.boundingBox()
    await keepOn(page, 'density' in props)
    await nextStep(page)
    await expect(flip(page)).toBeEnabled()
    await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
    expect(await bar.boundingBox()).toEqual(before)
    await expect(bar.getByTestId('flip-picture')).toHaveCount(0)

    const off = (await control(page).boundingBox())!
    expect(off.y).toBeGreaterThanOrEqual(before!.y + before!.height - 1)
    const map = (await host(page).boundingBox())!
    const centre = off.x + off.width / 2
    // In the middle of what the zoom buttons leave
    expect(Math.abs(centre - (map.x + map.width / 2))).toBeLessThan(40)

    // The line below it goes while B is shown, and comes back
    await press(page, 'Pictures wait')
    await nextStep(page)
    await expect(line(page)).toContainText('Loading')
    expect((await line(page).boundingBox())!.y).toBeGreaterThanOrEqual(
      off.y + off.height,
    )
    const button = await flip(page).boundingBox()
    await hold(page)
    await showsB(page)
    await expect(title(page)).toBeVisible()
    expect(await control(page).boundingBox()).toEqual(off)
    expect(await flip(page).boundingBox()).toEqual(button)
    await page.waitForTimeout(400)
    await page.mouse.up()
    await expect(title(page)).toBeHidden()
    expect(await control(page).boundingBox()).toEqual(off)
  })
}

test('a press on it is not one on the map', async ({ mount, page }) => {
  await compare(mount, page)
  const getView = () =>
    page.evaluate(() => {
      const [map] = (window as unknown as StoryWindow).storyService.maps
      return [...map.getCenter().toArray(), map.getZoom()]
    })
  const before = await getView()
  const chart = await page.getByTestId('chart').textContent()
  await flip(page).dblclick()
  await flip(page).click()
  await hold(page)
  await page.mouse.move(500, 300, { steps: 4 })
  await page.mouse.up()
  await page.waitForTimeout(500)
  expect(await getView()).toEqual(before)
  await expect(page.getByTestId('point-value')).toHaveCount(0)
  await expect(page.getByTestId('chart')).toHaveText(chart!)
})

test('keeps the focus, and comes after the controls', async ({
  mount,
  page,
}) => {
  await compare(mount, page)
  await press(page, 'Pictures wait')
  await flip(page).focus()
  const asked = await count(page)
  await pan(page)
  await expect.poll(() => count(page)).toBe(asked + 2)
  await expect(flip(page)).toHaveAccessibleName(/^B is loading/)
  await expect(flip(page)).toBeFocused()
  await page.evaluate(() =>
    (window as unknown as StoryWindow).storyService.release(),
  )
  await expect(flip(page)).toHaveAccessibleName(/^Hold for B/)
  await expect(flip(page)).toBeFocused()
  const isAfter = await page.evaluate(() => {
    const controls = document.querySelector('.mapcomponent__controls-container')
    const flip = document.querySelector('.kept-picture')
    return controls!.compareDocumentPosition(flip!)
  })
  expect(isAfter).toBe(4) // Node.DOCUMENT_POSITION_FOLLOWING
})

/** What is over something else on the map, or outside it */
const getCollisions = (page: Page) =>
  page.evaluate(() => {
    const map = document.querySelector('[data-testid="map-host"]')!
    const parts = [
      '.mapcomponent__controls-container .map-control',
      '.kept-picture',
      '[data-testid="map-status"]',
      '.maplibregl-ctrl-top-right > *',
      '.map-legend__plate',
      '.spatial-display__slider',
    ]
      .flatMap((selector) =>
        [...map.querySelectorAll(selector)].map((element) => ({
          selector,
          box: element.getBoundingClientRect(),
        })),
      )
      .filter(({ box }) => box.width > 0 && box.height > 0)
    const frame = map.getBoundingClientRect()
    return parts.flatMap(({ selector, box: a }, index) => {
      const isOutside = a.left < frame.left || a.right > frame.right
      const over = parts
        .slice(index + 1)
        .filter(({ selector: other, box: b }) => {
          return (
            other !== selector &&
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
          )
        })
      return [
        ...(isOutside ? [`${selector} outside`] : []),
        ...over.map(({ selector: other }) => `${selector} over ${other}`),
      ]
    })
  })

for (const { name, width, props } of places) {
  test(`overlaps nothing ${name}, with long texts in German`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height: 760 })
    const isPhone = 'density' in props
    await mount(story, {
      hasLayerControls: true,
      layer: 'members',
      locale: 'de',
      height: 560,
      ...props,
    })
    await expect.poll(async () => (await getOpacities(page))[0]).toBe(1)
    await keepOn(page, isPhone)
    await press(page, 'Nächster Zeitschritt')
    await expect(flip(page)).toHaveAccessibleName(/^Halten für B/)
    // FEWS still has the run of B after it was loaded
    const getLooks = () =>
      page.evaluate(
        () =>
          (window as unknown as StoryWindow).storyService.requests.filter(
            ({ request }) => request === 'GetCapabilities',
          ).length,
      )
    const looks = await getLooks()
    await press(page, 'Refresh')
    await expect.poll(getLooks).toBeGreaterThan(looks)
    await page.waitForTimeout(200)
    await press(page, 'Newer run')
    await expect(flip(page)).toHaveAccessibleName(/^Halten für B: .* T0 /)
    expect(await getCollisions(page)).toEqual([])
    await flip(page).click()
    await showsB(page)
    expect(await getCollisions(page)).toEqual([])
    await flip(page).click()
    await press(page, 'Pictures fail')
    await press(page, 'Nächster Zeitschritt')
    await expect(line(page)).toContainText('fehlgeschlagen')
    expect(await getCollisions(page)).toEqual([])
  })
}

for (const { name, width, props } of places.slice(2)) {
  test(`shows the whole of a long name ${name}`, async ({ mount, page }) => {
    await page.setViewportSize({ width, height: 760 })
    await mount(story, {
      hasLayerControls: true,
      layer: 'model',
      locale: 'de',
      height: 560,
      ...props,
    })
    await expect.poll(async () => (await getOpacities(page))[0]).toBe(1)
    // Two runs of the day before with the same T0
    await page.evaluate(() => {
      const { storyService } = window as unknown as StoryWindow
      storyService.runStart = '2026-12-25T18:00:00Z'
      storyService.chosenStart = '2026-12-25T18:00:00Z'
    })
    const asked = await count(page)
    await press(page, 'Refresh')
    await expect.poll(() => count(page)).toBe(asked + 1)
    await expect(line(page)).toBeHidden()
    await keepOn(page, 'density' in props)
    await expect
      .poll(async () => (await getPictures(page)).at(-1)?.taskRun)
      .toBe('run-18')
    await press(page, 'Choose a run')
    const long =
      /26\. Dez\., 10:00 · T0 25\. Dez\., 18:00, gestartet 25\. Dez\., 20:30$/
    await expect(flip(page)).toHaveAccessibleName(long)
    await expect(flip(page)).toHaveAccessibleName(/^Halten für B/)
    const isWhole = () =>
      flip(page).evaluate((button) => {
        const frame = button.getBoundingClientRect()
        const texts = [...button.querySelectorAll('.kept-picture__text')]
        return texts.map((text) => {
          const box = text.getBoundingClientRect()
          return (
            text.scrollHeight <= text.clientHeight + 1 &&
            text.scrollWidth <= text.clientWidth + 1 &&
            box.top >= frame.top &&
            box.bottom <= frame.bottom
          )
        })
      })
    const chip = page.locator('.kept-picture')
    // The row of a phone slides, with the chosen run in it
    const getOwnCollisions = async () =>
      (await getCollisions(page)).filter((fault) => /kept-picture/.test(fault))
    // The toolbar can have another row for the run. Then both are asked again
    await page.waitForTimeout(500)
    await expect.poll(isWhole).toEqual([true, true])
    expect(await getOwnCollisions()).toEqual([])
    const off = await chip.boundingBox()
    await flip(page).click()
    await expect(title(page)).toBeVisible()
    await expect(title(page)).toHaveText(long)
    expect(await chip.boundingBox()).toEqual(off)
    expect(await getOwnCollisions()).toEqual([])
    await flip(page).click()

    // Without a picture the control has the same name, and still is small
    const frame = (await host(page).boundingBox())!
    const expectSmall = async (names: RegExp[]) => {
      expect(await isWhole()).toEqual([true])
      expect(await getOwnCollisions()).toEqual([])
      const box = (await chip.boundingBox())!
      expect(box.height).toBeLessThan(100)
      for (const name of names) {
        const button = chip.getByRole('button', { name })
        await expect(button).toBeVisible()
        const { x, width, y, height } = (await button.boundingBox())!
        expect(x + width).toBeLessThanOrEqual(frame.x + frame.width)
        expect(y + height).toBeLessThanOrEqual(box.y + box.height + 1)
        expect(width).toBeGreaterThanOrEqual(32)
      }
    }
    await press(page, 'Pictures wait')
    await pan(page)
    await expect(flip(page)).toHaveAccessibleName(/^B wird geladen/)
    await expect(flip(page)).toHaveAccessibleName(long)
    await expectSmall([/^Vergleich beenden/])
    await press(page, 'Pictures fail')
    await page.evaluate(() => {
      const [map] = (window as unknown as StoryWindow).storyService.maps
      map.jumpTo({ center: [5.1, 52] })
    })
    await expect(flip(page)).toHaveAccessibleName(/^B nicht geladen/)
    await expect(flip(page)).toHaveAccessibleName(long)
    await expectSmall([/^Erneut versuchen$/, /^Vergleich beenden/])
  })
}
