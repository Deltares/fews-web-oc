import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/MapState/Default'
const sized = 'spatialdisplay/SpatialDisplay/WithRun'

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
  await expect(plate(page)).toContainText('34 h old', { useInnerText: true })
  await expect(showCurrent(page)).toBeVisible()
  // The age changes by itself and is not announced each time
  const said = page.getByTestId('map-run-spoken')
  await expect(said).toContainText(
    'Not the current run · Reach model · T0 25 Dec 00:00',
  )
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
  await expect(line(page)).toHaveText('T0 25 Dec 00:00 · 34 h old')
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

test('shortens a long description, and keeps all of it at hand', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'whatIf' })
  const description =
    'Spill at the weir with all gates closed during the first six hours'
  await setRun(page, { description })
  await press(page, 'Choose a run')
  // The plate cuts it off where there is no room
  await expect(plate(page).getByTitle(description)).toBeVisible()
  await expect(page.getByTestId('map-run-spoken')).toContainText(description)
  await expect(legend(page)).toContainText(
    'Spill at the weir with all gates closed during…',
  )
  await expectTwoLines(page)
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

test('says when the time is outside the run', async ({ mount, page }) => {
  await open(mount, page, { runs: 'older' })
  await setRun(page, {
    outputStartTime: '2026-12-26T03:00:00Z',
    outputEndTime: '2026-12-26T12:00:00Z',
  })
  await press(page, 'Choose a run')
  await expect(line(page)).toContainText('Non-current')
  const outside = page.getByTestId(/^rail-outside-/)
  await expect(outside).toHaveCount(2)
  const said = page.getByTestId('map-run-spoken')
  // There before anything is outside, so that what appears in it is said
  await expect(said).toHaveAttribute('aria-live', 'polite')
  const note = page.locator('.map-legend__note')

  // Still reachable
  await slider(page).press('End')
  await expect
    .poll(() => getLastPicture(page))
    .toBe('chosen 2026-12-26T23:00:00.000Z')
  await expect(line(page)).toHaveText('Outside this run: it ends 26 Dec 12:00')
  await expect(plate(page)).toContainText(
    'Outside this run: it ends 26 Dec 12:00',
    { useInnerText: true },
  )
  // What the legend says of the highest values may not be of this picture
  await expect(note).toBeHidden()
  const atEnd = await said.textContent()
  expect(atEnd).toContain('Outside this run: it ends 26 Dec 12:00')
  expect(atEnd).not.toContain('23:00')
  // Another time outside has nothing new to say
  await slider(page).press('ArrowLeft')
  await expect(slider(page)).toHaveAttribute('aria-valuetext', /22:00/)
  expect(await said.textContent()).toBe(atEnd)

  await slider(page).press('Home')
  await expect(line(page)).toHaveText(
    'Outside this run: it starts 26 Dec 03:00',
  )
  // Nothing is claimed within the output
  for (let step = 0; step < 3; step++) await slider(page).press('ArrowRight')
  await expect(line(page)).toContainText('Non-current')
  await expect(said).not.toContainText('Outside')
  await expect(note).toBeVisible()

  await showCurrent(page).click()
  await expect(outside).toHaveCount(0)
})

test('announces a time outside the run where there is no plate', async ({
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
  await expect(line(page)).toContainText('Outside this run')
  await expect(plate(page)).toBeHidden()
  await expect(
    page.locator('.slider-data-info [aria-live="polite"]'),
  ).toHaveText('Outside this run: it ends 26 Dec 12:00')
})

/** Nothing is said of a run: the map is as without one */
async function expectNoRun(page: Page) {
  await expect(plate(page)).toBeHidden()
  await expect(legend(page)).toBeHidden()
  await expect(page.getByTestId(/^rail-outside-/)).toHaveCount(0)
  await expect(line(page)).not.toContainText('Non-current')
  await expect(line(page)).not.toContainText('Outside')
}

test('says nothing of a run for a layer that it did not make', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'observed' })
  await expect(line(page)).toHaveText('newest 10:00 · 10 min ago')
  // The run ends before the last observation
  await setRun(page, { outputEndTime: '2026-12-26T06:00:00Z' })
  await press(page, 'Choose a run')
  await expect.poll(() => getLastPicture(page)).toMatch(/^chosen /)
  await slider(page).press('End')
  await expect(slider(page)).toHaveAttribute('aria-valuetext', /10:00/)
  await expect(line(page)).toHaveText('newest 10:00 · 10 min ago')
  await expectNoRun(page)
})

test('says nothing of a run that starts at another time than the layer', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  // The layer of the run has its T0; FEWS names no layers of the run
  await setRun(page, { topologyAssociations: undefined })
  await page.evaluate(() => {
    const service = (window as unknown as StoryWindow).storyService
    const run = service.chosenRun as { id: string }
    // The layer keeps its own T0 for this run
    service.chosenRun = { ...run, id: run.id, time0: '2026-12-24T00:00:00Z' }
  })
  await press(page, 'Choose a run')
  await expect.poll(() => getLastPicture(page)).toMatch(/^chosen /)
  await expect(line(page)).toContainText('T0')
})

test('claims no end of a run without knowing its layers', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await setRun(page, {
    topologyAssociations: undefined,
    outputEndTime: '2026-12-26T12:00:00Z',
  })
  await press(page, 'Choose a run')
  await slider(page).press('End')
  await expect
    .poll(() => getLastPicture(page))
    .toBe('chosen 2026-12-26T23:00:00.000Z')
  await expect(line(page)).toContainText('Non-current')
  await expect(line(page)).not.toContainText('Outside')
  await expect(page.getByTestId(/^rail-outside-/)).toHaveCount(0)
})

test('does not name one of several what-ifs of the same start', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'twoScenarios' })
  await expect(line(page)).toHaveText('What-if · T0 26 Dec 00:00 · 10 h old')
  await expect(legend(page)).toHaveText('What-if · T0 26 Dec 00:00')
})

for (const answer of ['with an empty list', 'with an error']) {
  test(`keeps the warning when FEWS answers ${answer}`, async ({
    mount,
    page,
  }) => {
    await chooseOlderRun(mount, page)
    await expect(plate(page)).toBeVisible()
    await page.evaluate((isError) => {
      const service = (window as unknown as StoryWindow).storyService
      if (isError) service.runsFail = true
      else service.chosenRun = undefined
    }, answer === 'with an error')
    const asked = await countRunQueries(page)
    await press(page, 'Refresh')
    await expect.poll(() => countRunQueries(page)).toBeGreaterThan(asked)
    await page.waitForTimeout(200)
    await expect(plate(page)).toContainText('Not the current run', {
      useInnerText: true,
    })
    await expect(line(page)).toContainText('Non-current')
  })
}

test('takes "not current" from the panel when the request fails', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await page.evaluate(() => {
    const service = (window as unknown as StoryWindow).storyService
    service.runsFail = true
    service.chosenIsCurrent = false
  })
  await press(page, 'Choose a run')
  await expect.poll(() => getLastPicture(page)).toMatch(/^chosen /)
  await expect(plate(page)).toContainText('Not the current run', {
    useInnerText: true,
  })
  await expect(line(page)).toContainText('Non-current')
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
  await expect(plate(page)).toContainText('Not the current run', {
    useInnerText: true,
  })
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
  await expect(plate(page)).toContainText('Not the current run · T0 26 Dec', {
    useInnerText: true,
  })
  await expect(line(page)).toContainText('B: Non-current')
})

test('says it over moving lines as well', async ({ mount, page }) => {
  await mount(story, { layer: 'wind', runs: 'older', width: 1000 })
  await expect(line(page)).toContainText('T0')
  await press(page, 'Choose a run')
  await expect(plate(page)).toContainText('Not the current run', {
    useInnerText: true,
  })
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

const countRunQueries = (page: Page) =>
  page.evaluate(
    () => (window as unknown as StoryWindow).storyService.runQueries.length,
  )

/** The plate has its two lines at most */
async function expectTwoLines(page: Page) {
  const { height, line } = await plate(page).evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    line: Math.max(
      parseFloat(getComputedStyle(element).lineHeight),
      element.querySelector('button')?.getBoundingClientRect().height ?? 0,
    ),
  }))
  expect(height).toBeLessThanOrEqual(2 * line + 6)
}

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

// The toolbar is one line when the list of runs is not in it, as with less in it
async function openSized(
  mount: Mount,
  page: Page,
  [width, height]: number[],
  props: { levels?: number; longName?: boolean },
  isOutside = false,
) {
  await page.setViewportSize({ width: 1300, height: 800 })
  await mount(sized, { width, height, ...props })
  await page.evaluate(
    (run) => Object.assign(window, { storyRun: run }),
    isOutside ? 'outside' : 'older',
  )
  await expect(levelsOf(page).first()).toBeVisible()
  await press(page, 'Choose a run')
  await expect(plate(page)).toBeVisible()
  await page.evaluate(() => {
    const select = document.querySelector('[aria-label="Select task run"]')
    ;(select!.closest('.map-control') as HTMLElement).style.display = 'none'
  })
  if (isOutside) {
    await slider(page).press('End')
    await expect(plate(page)).toContainText(
      /Outside this run|Run (ends|starts)/,
      {
        useInnerText: true,
      },
    )
  }
}

const levelsOf = (page: Page) => page.locator('.threshold-key__level')

/** How many of the levels of the key are seen whole, with nothing over them */
const countSeenLevels = (page: Page) =>
  levelsOf(page).evaluateAll(
    (levels) =>
      levels.filter((level) => {
        const entry = level.querySelector('.threshold-key__entry') ?? level
        const { left, top, bottom, width, height } =
          entry.getBoundingClientRect()
        return [
          [left + 3, top + 2],
          [left + width / 2, top + height / 2],
          [left + 3, bottom - 2],
        ].every(([x, y]) => level.contains(document.elementFromPoint(x, y)))
      }).length,
  )

for (const size of [
  [900, 260],
  [560, 240],
  [400, 300],
  [400, 260],
  [320, 300],
]) {
  for (const levels of [1, 3]) {
    for (const isOutside of [false, true]) {
      const where = isOutside ? 'outside' : 'inside'
      test(`shows the levels on a map of ${size.join(' by ')}, ${levels} crossed, ${where} the run`, async ({
        mount,
        page,
      }) => {
        await openSized(mount, page, size, { levels }, isOutside)
        // All that the key shows, which is one line where there is little room
        await expect
          .poll(async () => (await countSeenLevels(page)) > 0)
          .toBe(true)
        await expect
          .poll(() => countSeenLevels(page))
          .toBe(await levelsOf(page).count())
        // The plate says it, so the legend does not
        await expect(legend(page).locator('p', { hasText: 'T0' })).toHaveCount(
          0,
        )
      })
    }
  }
}

test('keeps the plate above the slider on a very small map', async ({
  mount,
  page,
}) => {
  await openSized(mount, page, [320, 220], { levels: 1 }, true)
  const box = (await plate(page).boundingBox())!
  const rail = (await page.locator('.datetime-slider').boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(rail.y)
})

test('cuts off a long name of a workflow, and keeps it at hand', async ({
  mount,
  page,
}) => {
  await openSized(mount, page, [900, 420], { longName: true })
  const name = 'Expected precipitation of the made-up upper basin model'
  await expect(plate(page).getByTitle(name)).toBeVisible()
  await expect(page.getByTestId('map-run-spoken')).toContainText(name)
  await expectTwoLines(page)
})

test('keeps the run in the legend of a map with room', async ({
  mount,
  page,
}) => {
  await openSized(mount, page, [900, 600], { levels: 3 })
  await expect(legend(page)).toContainText('Non-current · T0')
})
