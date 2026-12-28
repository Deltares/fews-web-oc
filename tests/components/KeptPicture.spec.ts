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
  runQueries: object[]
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
  await expect(flip(page)).toHaveText(/^Same as B: 26 Dec.*\d\d:00$/)
  await nextStep(page)
  await expect(flip(page)).toHaveText(/^Hold for B: 26 Dec.* 10:00$/)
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
  await expect(title(page)).toHaveText(/^B26 Dec.* 10:00$/)
  await expect(spoken(page)).toHaveText(/^B is shown: .*10:00$/)
  await expect(flip(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(slider).toContainText('11:00')
  await expect(page.getByTestId('slider-side')).toHaveText('A')
  await page.waitForTimeout(400)
  await page.mouse.up()
  await showsA(page)
  await expect(title(page)).toHaveCount(0)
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
  await expect(flip(page)).toHaveText(/^B is loading: .*10:00$/)
  await expect(flip(page)).toHaveAttribute('aria-disabled', 'true')
  await flip(page).click({ force: true })
  await page.keyboard.press('b')
  expect(await getOpacities(page)).toEqual([1, 0])
  await press(page, 'Answer now')
  await expect(flip(page)).toHaveText(/^Hold for B/)
  await showsA(page)

  await press(page, 'Pictures fail')
  await pan(page)
  await expect(flip(page)).toHaveText(/^B not loaded: .*10:00$/)
  await expect.poll(async () => (await getOpacities(page))[1]).toBe(0)
  await press(page, 'Pictures come')
  await expect(spoken(page)).toHaveText(/^B not loaded/)
  const before = await count(page)
  await page
    .getByRole('group', { name: 'Compare with picture B' })
    .getByRole('button', { name: 'Retry' })
    .click()
  await expect(flip(page)).toHaveText(/^Hold for B/)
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
  await expect(flip(page)).toHaveText(/^B is loading: .*10:00$/)
  await expect.poll(async () => (await getOpacities(page))[1]).toBe(0)
  await expect(title(page)).toHaveCount(0)
  await expect.poll(() => count(page)).toBe(5)
  await press(page, 'Answer now')
  await expect(flip(page)).toHaveText(/^Hold for B/)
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
  await expect(flip(page)).toHaveText(/^Hold for B: .*10:00$/)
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
  await expect(flip(page)).toHaveText('Hold for B: member 1')
  await flip(page).click()
  await showsB(page)
  await expect(title(page)).toHaveText(/^B26 Dec.*10:00 · member 1$/)
  expect((await getPictures(page)).map(({ member }) => member)).toEqual([
    '1',
    '1',
    '2',
  ])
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
  await expect(flip(page)).toHaveText(/11:00$/)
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
  await expect(flip(page)).toHaveText(/^B waits for a pause: /)
  expect((await getPictures(page)).filter(isOfB)).toHaveLength(2)
  await press(page, 'Pause')
  await expect(flip(page)).toHaveText(/^Hold for B/)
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
  await expect(flip(page)).toHaveText(/^Hold for B/)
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
    await expect(flip(page)).toHaveText(/^Hold for B: .*10:00$/)
    await flip(page).click()
    await showsB(page)
    const boxes = await Promise.all(
      [
        page.locator('.map-controls-bar__row'),
        page.locator('.kept-picture'),
        line(page),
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
  await expect(flip(page)).toHaveText(/10:00 · T0 00:00$/)
  await expect.poll(() => count(page)).toBe(5)
  expect((await getPictures(page)).filter(isOfB)).toHaveLength(asked)
  await press(page, 'Previous time step')
  // The same time of two runs is not the same picture
  await expect(flip(page)).toHaveText(/^Hold for B: T0 26 Dec.*00:00$/)
  await flip(page).click()
  await showsB(page)
  await expect(title(page)).toHaveText(/^B26 Dec.*10:00 · T0 00:00$/)
  await expect(page.locator('.datetime-slider')).toContainText('B: T0 00:00')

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
  await expect(flip(page)).toHaveText(/^Same as B: 26 Dec.*10:00$/)
  await nextStep(page)
  await expect(flip(page)).toHaveText(/^Hold for B: 26 Dec.* 10:00$/)

  await press(page, 'Newer run')
  await expect(flip(page)).toHaveText(/10:00 · T0 00:00$/)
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
  await expect(page.locator('.datetime-slider')).toContainText('B: T0 00:00')
  expect(
    await page.evaluate(
      () => (window as unknown as StoryWindow).storyService.runQueries,
    ),
  ).toEqual([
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
  await expect(flip(page)).toHaveText(/^Same as B/)
  const asked = await count(page)
  await nextStep(page)
  await expect.poll(() => count(page)).toBe(asked + 1)
  await press(page, 'Previous time step')
  await expect.poll(() => count(page)).toBe(asked + 2)
  await expect(line(page)).toBeHidden()
  // A newer run can have come by now
  await expect(flip(page)).toHaveText(/^Hold for B: .*10:00$/)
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
  await expect(flip(page)).toHaveText(/^Hold for B/)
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
  await expect(flip(page)).toHaveText(/T0 00:00/)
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
  await expect(flip(page)).toHaveText(/^Hold for B/)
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
  await expect(flip(page)).toHaveText(/^Same as B: .*\d\d:00$/)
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
