import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'
import { createVelocityTiff } from './velocityTiff'

const story = 'spatialdisplay/MapState/Default'
const now = '2026-12-26T10:10:00Z'

interface StoryService {
  pictures: 'ok' | 'wait' | 'fail'
  requests: { request: string; time: string | null }[]
  maps: MapLibreMap[]
  velocities?: BodyInit
  times?: string[]
  visualiserTimes?: string[]
}
type Mount = (id: string, props?: object) => Promise<unknown>
type StoryWindow = Window & { storyService: StoryService }

const line = (page: Page) => page.getByTestId('map-status')
const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

/** What the map draws of the layer: 0 is nothing */
const getOpacity = (page: Page) =>
  page.evaluate(() => {
    const [map] = (window as unknown as StoryWindow).storyService.maps
    const raster = map.getStyle().layers.find(({ type }) => type === 'raster')
    return raster && map.getPaintProperty(raster.id, 'raster-opacity')
  })
const countPictures = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as StoryWindow).storyService.requests.filter(
        ({ request }) => request === 'GetMap',
      ).length,
  )
const getView = (page: Page, index = 0) =>
  page.evaluate((index) => {
    const map = (window as unknown as StoryWindow).storyService.maps[index]
    // No map yet
    if (!map) return undefined
    const { lng, lat } = map.getCenter()
    const zoom = Math.round(map.getZoom() * 1000) / 1000
    return { lng: Math.round(lng), lat: Math.round(lat), zoom }
  }, index)
const lookAt = (page: Page, center: [number, number], zoom: number) =>
  page.evaluate(
    ([center, zoom]) => {
      const [map] = (window as unknown as StoryWindow).storyService.maps
      map.jumpTo({ center, zoom })
    },
    [center, zoom] as const,
  )

/** Waits until the first picture is on the map */
async function isDrawn(page: Page) {
  await expect.poll(() => countPictures(page)).toBeGreaterThan(0)
  await expect.poll(() => getOpacity(page)).toBe(1)
  await expect(line(page)).toBeHidden()
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(now) })
})

const nextStep = (page: Page) => press(page, 'Next time step')

test('says that it loads, with the time of the picture on the map', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await press(page, 'Pictures wait')
  await nextStep(page)
  await expect(line(page)).toHaveText(/^Loading \d\d:00 · map shows \d\d:00$/)
  expect(await getOpacity(page)).toBeLessThan(1)
  await press(page, 'Answer now')
  await expect(line(page)).toBeHidden()
  expect(await getOpacity(page)).toBe(1)
})

test('removes the picture after a failure, and tries again once', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await press(page, 'Pictures fail')
  await nextStep(page)
  await expect(line(page)).toContainText(/Map picture for 26 Dec.* failed/)
  await expect(line(page)).not.toContainText('map shows')
  // The button is not announced with the text
  await expect(page.getByRole('status')).toHaveText(/failed$/)
  await expect.poll(() => getOpacity(page)).toBe(0)

  const before = await countPictures(page)
  await press(page, 'Retry')
  await expect(line(page)).toContainText('failed')
  await page.waitForTimeout(500)
  expect(await countPictures(page)).toBe(before + 1)

  await press(page, 'Pictures come')
  await page.getByRole('button', { name: 'Retry' }).focus()
  await page.keyboard.press('Enter')
  await expect(line(page)).toBeHidden()
  await expect.poll(() => getOpacity(page)).toBe(1)
  // The keyboard goes on at the map, not at the top of the page
  await expect(page.getByRole('region', { name: 'Map' })).toBeFocused()
})

for (const { name, next } of [
  { name: 'the next time', next: nextStep },
  { name: 'another area', next: (page: Page) => lookAt(page, [5.2, 52], 7) },
  { name: 'a retry', next: (page: Page) => press(page, 'Retry') },
]) {
  test(`a removed picture stays away while ${name} loads`, async ({
    mount,
    page,
  }) => {
    await mount(story)
    await isDrawn(page)
    await press(page, 'Pictures fail')
    await nextStep(page)
    await expect(line(page)).toContainText('failed')
    await expect.poll(() => getOpacity(page)).toBe(0)

    await press(page, 'Pictures wait')
    await next(page)
    await expect(line(page)).toContainText('Loading')
    await expect(line(page)).not.toContainText('map shows')
    expect(await getOpacity(page)).toBe(0)
    await press(page, 'Answer now')
    await expect(line(page)).toBeHidden()
    await expect.poll(() => getOpacity(page)).toBe(1)
  })
}

test('keeps the picture of the area before, and says so', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await press(page, 'Pictures fail')
  await lookAt(page, [5.2, 51.9], 7)
  await expect(line(page)).toContainText('failed · map shows an earlier')
  await expect.poll(() => getOpacity(page)).toBe(0.4)
})

test('never lets a late answer replace a newer time', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await press(page, 'Pictures wait')
  await nextStep(page)
  await expect(line(page)).toBeVisible()
  await press(page, 'Pictures come')
  await nextStep(page)
  await expect(line(page)).toBeHidden()
  await press(page, 'Answer now')
  await page.waitForTimeout(300)
  await expect(line(page)).toBeHidden()
  expect(await getOpacity(page)).toBe(1)
})

test('says that the layer could not be loaded, and keeps the time', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await nextStep(page)
  const time = page.locator('.datetime-slider__date-time')
  const chosen = await time.textContent()
  await press(page, 'Layers fail')
  await press(page, 'Layer Snow')
  await expect(line(page)).toContainText('Layer information not loaded')
  await press(page, 'Layers come')
  await press(page, 'Retry')
  await expect(line(page)).toBeHidden()
  await expect(time).toHaveText(chosen!)
})

test('says that there is no data or no layer', async ({ mount, page }) => {
  await mount(story, { layer: 'fog' })
  await expect(line(page)).toHaveText('No data in this layer')
  await mount(story, { layer: 'unknown', key: 1 })
  await expect(line(page)).toHaveText('No map layer for this node')
})

test('says nothing at a node with only locations, which it opens at', async ({
  mount,
  page,
}) => {
  await mount(story, {
    layer: '',
    locations: [
      [4, 52],
      [6, 51],
    ],
  })
  await expect.poll(async () => (await getView(page))?.lng).toBe(5)
  await page.waitForTimeout(800)
  await expect(line(page)).toBeHidden()
  await expect(
    page.getByRole('button', { name: 'Zoom to locations' }),
  ).toBeVisible()
})

test('opens at the layer and has a way back', async ({ mount, page }) => {
  await mount(story)
  await isDrawn(page)
  const start = await getView(page)
  expect(start).toMatchObject({ lng: 5, lat: 52 })
  expect(start?.zoom).toBeGreaterThan(5)

  await lookAt(page, [80, 10], 6)
  await expect(line(page)).toContainText('Data lies outside this view')
  await press(page, 'Zoom to it')
  await expect.poll(() => getView(page)).toEqual(start)
  await expect(line(page)).toBeHidden()
})

test('has a menu with only the choices that exist', async ({ mount, page }) => {
  await mount(story, { box: 'basin' })
  await isDrawn(page)
  await press(page, 'Zoom to')
  await expect(page.getByRole('menuitem')).toHaveText(['Layer', 'Node area'])
  const before = await getView(page)
  await page.getByRole('menuitem', { name: 'Layer' }).click()
  await expect
    .poll(async () => (await getView(page))?.zoom)
    .toBeGreaterThan(before!.zoom + 0.3)
})

test('keeps the view of the user, unless another node is not in it', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await lookAt(page, [5, 52], 9)
  await press(page, 'Layer Snow')
  await isDrawn(page)
  expect(await getView(page)).toEqual({ lng: 5, lat: 52, zoom: 9 })
  await press(page, 'Far node')
  await expect.poll(async () => (await getView(page))?.lng).toBeGreaterThan(70)
})

test('says that the data is too small to see', async ({ mount, page }) => {
  await mount(story, { layer: 'pond', box: 'basin' })
  await expect(line(page)).toContainText('Data is very small in this view')
})

test('synchronised maps are at the same place', async ({ mount, page }) => {
  await page.setViewportSize({ width: 1300, height: 700 })
  await mount(story, { maps: 3 })
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as StoryWindow).storyService.maps.length,
      ),
    )
    .toBe(3)
  await lookAt(page, [6, 50], 7)
  expect(await getView(page, 1)).toEqual({ lng: 6, lat: 50, zoom: 7 })
  expect(await getView(page, 2)).toEqual({ lng: 6, lat: 50, zoom: 7 })
})

test('while it plays, the time is that of the picture', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  const time = page.locator('.datetime-slider__date-time')
  const shown = await time.textContent()
  await press(page, 'Pictures wait')
  await press(page, 'Play')
  await page.waitForTimeout(700)
  await expect(line(page)).toBeHidden()
  await expect(time).toHaveText(shown!)
  // It has stopped, so it says so after all
  await expect(line(page)).toContainText('Loading')
  await expect(page.getByRole('status')).toHaveAttribute('aria-live', 'off')
  await press(page, 'Answer now')
  await expect(time).not.toHaveText(shown!)
})

const day = Array.from({ length: 24 }, (_, hour) =>
  new Date(Date.UTC(2026, 11, 26, hour)).toISOString(),
)
/** The times that the map gets with its next capabilities */
const setTimes = (page: Page, times: string[]) =>
  page.evaluate((times) => {
    const { storyService } = window as unknown as StoryWindow
    storyService.times = times
  }, times)
/** The time of the last picture that the map asked for */
const getLastTime = (page: Page) =>
  page.evaluate(() => {
    const { requests } = (window as unknown as StoryWindow).storyService
    const last = requests.findLast(({ request }) => request === 'GetMap')
    return new Date(last?.time ?? '').toISOString()
  })
/** Another map or newer data, without the time that the slider is at */
const otherTimes = [
  {
    name: 'its oldest times go',
    start: 2,
    times: day.slice(12),
    change: 'Refresh',
  },
  {
    name: 'a layer with other steps comes',
    start: 9,
    times: day.filter((_, hour) => hour % 6 === 0),
    change: 'Layer Rain of the model',
  },
]

for (const { name, start, times, change } of otherTimes) {
  test(`goes on playing when ${name}`, async ({ mount, page }) => {
    await mount(story)
    await isDrawn(page)
    const slider = page.getByRole('slider')
    const address = page.getByTestId('address')
    await slider.fill(String(start))
    await expect(address).toHaveText(`/?time=${day[start]}`)
    await setTimes(page, times)
    await press(page, 'Play')
    await press(page, change)
    await expect(slider).toHaveAttribute('max', String(times.length - 1))

    // It plays on, and a time while it plays is not a chosen one
    const first = await slider.inputValue()
    await expect(slider).not.toHaveValue(first)
    await expect(address).toHaveText(`/?time=${day[start]}`)

    // Where it is stopped the map has a picture of that time
    await press(page, 'Pause')
    const stopped = times[Number(await slider.inputValue())]
    await expect(address).toHaveText(`/?time=${stopped}`)
    await expect.poll(() => getLastTime(page)).toBe(stopped)
  })

  test(`goes on with a drag when ${name}`, async ({ mount, page }) => {
    await mount(story)
    await isDrawn(page)
    const slider = page.getByRole('slider')
    const address = page.getByTestId('address')
    const track = page.locator('[data-slot="slider-control"]')
    const box = (await track.boundingBox())!
    const at = (part: number) =>
      [box.x + box.width * part, box.y + box.height / 2] as const
    await page.mouse.move(...at(start / 23))
    await page.mouse.down()
    await expect(slider).toHaveValue(String(start))
    await setTimes(page, times)
    // The mouse is in use: the button is not clicked but called
    await page
      .getByRole('button', { name: change, exact: true })
      .dispatchEvent('click')
    await expect(slider).toHaveAttribute('max', String(times.length - 1))
    await page.waitForTimeout(600)
    await expect(address).toHaveText('/')

    await page.mouse.move(...at(0.99))
    await expect(slider).toHaveValue(String(times.length - 1))
    await page.mouse.up()
    await expect(address).toHaveText(`/?time=${times.at(-1)}`)
    await expect.poll(() => getLastTime(page)).toBe(times.at(-1))
  })
}

for (const { name, width, props } of [
  { name: 'a phone', width: 390, props: { density: 'touch' } },
  { name: 'a phone in the dark', width: 390, props: { theme: 'dark' } },
  { name: 'the toolbar', width: 1100, props: { framed: true } },
  { name: 'a desktop', width: 1100, props: {} },
]) {
  test(`does not cover the controls with ${name}`, async ({ mount, page }) => {
    await page.setViewportSize({ width, height: 760 })
    await mount(story, {
      ...props,
      locations: [
        [4, 52],
        [6, 51],
      ],
    })
    await isDrawn(page)
    await press(page, 'Pictures fail')
    await nextStep(page)
    await expect(line(page)).toBeVisible()
    const status = (await line(page).boundingBox())!
    for (const selector of [
      '.spatial-map-header',
      '.mapcomponent__controls-container .map-control',
      '.maplibregl-ctrl-top-right .maplibregl-ctrl-group',
    ]) {
      for (const control of await page.locator(selector).all()) {
        const box = await control.boundingBox()
        if (!box) continue
        const isApart =
          box.x + box.width <= status.x ||
          status.x + status.width <= box.x ||
          box.y + box.height <= status.y ||
          status.y + status.height <= box.y
        expect(isApart, selector).toBe(true)
      }
    }
    const host = (await page.getByTestId('map-host').boundingBox())!
    expect(status.x + status.width).toBeLessThanOrEqual(host.x + host.width)
    await expectNoViolations(page, '.map-status-line')
  })
}

test('says what moves on the map', async ({ mount, page }) => {
  await mount(story, { layer: 'wind' })
  await expect(page.locator('.map-legend__caption')).toHaveText(
    'Moving lines: direction',
  )
})

/** Opens the layer with streamlines, whose visualiser has only these times */
async function openWind(page: Page, times?: string[]) {
  await page.evaluate(
    ([bytes, times]) => {
      const { storyService } = window as unknown as StoryWindow
      storyService.velocities = new Uint8Array(bytes)
      storyService.visualiserTimes = times
    },
    [[...createVelocityTiff()], times] as const,
  )
  await press(page, 'Layer Wind')
  await expect.poll(() => getLines(page)).toBe('visible')
}
/** Small, as the lines are drawn without a graphics card */
async function mountSmall(page: Page, mount: Mount) {
  await page.setViewportSize({ width: 360, height: 500 })
  await mount(story, { height: 260 })
  await isDrawn(page)
}
/** Whether the map has lines, and shows them */
const getLines = (page: Page) =>
  page.evaluate(() => {
    const [map] = (window as unknown as StoryWindow).storyService.maps
    const id = map.getLayersOrder().find((id) => {
      return map.getLayer(id)?.type === 'custom'
    })
    if (!id) return undefined
    const { implementation } = map.getLayer(id) as unknown as {
      implementation: { boundingBoxWMS: number[] | null }
    }
    if (!implementation.boundingBoxWMS) return 'empty'
    return map.getLayoutProperty(id, 'visibility') ?? 'visible'
  })

test('streamlines name the time that they show', async ({ mount, page }) => {
  await mountSmall(page, mount)
  await openWind(page)
  await expect(line(page)).toBeHidden()

  await press(page, 'Pictures wait')
  await nextStep(page)
  await expect(line(page)).toHaveText(/^Loading \d\d:00 · map shows \d\d:00$/)
  expect(await getLines(page)).toBe('visible')
  await press(page, 'Answer now')
  await expect(line(page)).toBeHidden()
})

test('streamlines that failed go, and come back', async ({ mount, page }) => {
  await mountSmall(page, mount)
  await openWind(page)
  await press(page, 'Pictures fail')
  await nextStep(page)
  await expect(line(page)).toContainText('failed')
  await expect.poll(() => getLines(page)).toBe('none')
  await press(page, 'Pictures come')
  await press(page, 'Retry')
  await expect(line(page)).toBeHidden()
  expect(await getLines(page)).toBe('visible')
})

test('streamlines of the nearest time are not a failure', async ({
  mount,
  page,
}) => {
  await mountSmall(page, mount)
  await openWind(page, ['2026-12-26T06:00:00Z', '2026-12-26T18:00:00Z'])
  await expect(line(page)).toHaveText(/^Map shows .*\d\d:00$/)
  await expect(page.getByRole('button', { name: 'Retry' })).toHaveCount(0)
  await page.waitForTimeout(800)
  await expect(line(page)).toHaveText(/^Map shows/)
  expect(await getLines(page)).toBe('visible')
})

test('the address has a time that the user chose, not that of a run', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  const address = page.getByTestId('address')
  const follow = page.getByRole('button', { name: /^Follow/ })
  await press(page, 'Choose a run')
  await expect(follow).toHaveAttribute('aria-pressed', 'false')
  await page.waitForTimeout(1000)
  await expect(address).toHaveText('/')
  await press(page, 'Next time step')
  await expect(address).toHaveText(/^\/\?time=2026-/)
})

test('a run does not take the place of the time that the user chose', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  const address = page.getByTestId('address')
  const slider = page.getByRole('slider')
  await slider.fill('9')
  await expect(address).toHaveText(`/?time=${day[9]}`)
  // The run does not have the chosen time
  await setTimes(page, day.slice(12))
  await press(page, 'Choose a run')
  await expect(slider).toHaveAttribute('max', '11')
  await expect(slider).toHaveValue('0')
  await expect(page.getByTestId('slider-requested-unavailable')).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(address).toHaveText(`/?time=${day[9]}`)
})
