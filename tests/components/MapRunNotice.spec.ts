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
type Mount = (
  id: string,
  props?: object,
) => Promise<{ update: (props: object) => Promise<unknown> }>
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
  await expect(
    page.getByRole('button', { name: 'Select task run' }),
  ).toContainText('No picture here')
  await slider(page).press('End')
  await expect(slider(page)).toHaveAttribute('aria-valuetext', /10:00/)
  // Nothing is asked of a run that has nothing for the layer
  await expect.poll(() => getLastPicture(page)).toMatch(/^null /)
  await expect(line(page)).toHaveText('newest 10:00 · 10 min ago')
  await expectNoRun(page)
})

test('says only that a layer is not of the picked run when T0 differs', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  // FEWS names no layers of the run, and the layer has another T0
  await setRun(page, {
    topologyAssociations: undefined,
    time0: '2026-12-24T00:00:00Z',
  })
  await press(page, 'Choose a run')
  await expect.poll(() => getLastPicture(page)).toMatch(/^chosen /)
  await expect(line(page)).toContainText('Layer not from the picked run')
  await expectNoRun(page)
})

test('takes an empty list of layers of a run as not known', async ({
  mount,
  page,
}) => {
  await open(mount, page, { runs: 'older' })
  await setRun(page, {
    topologyAssociations: { layerIds: [] },
    outputEndTime: '2026-12-26T12:00:00Z',
  })
  await press(page, 'Choose a run')
  await slider(page).press('End')
  await expect(line(page)).toContainText('Non-current')
  await expect(line(page)).not.toContainText('Outside')
  await expect(plate(page)).toBeVisible()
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

const levelsOf = (page: Page) => page.locator('.threshold-key__level')
const selectWarning = (page: Page) => page.getByTestId('run-select-warning')

/** A map of a small panel, with crossed levels and a picked older run */
async function openSized(
  mount: Mount,
  page: Page,
  [width, height]: number[],
  props: { levels?: number; longName?: boolean } = {},
  run: 'older' | 'outside' | 'whatIf' = 'older',
) {
  await page.setViewportSize({ width: 1300, height: 800 })
  const component = await mount(sized, { width, height, ...props })
  await page.evaluate((run) => Object.assign(window, { storyRun: run }), run)
  await expect(levelsOf(page).first()).toBeAttached()
  await press(page, 'Choose a run')
  // Said on the plate, or else in the select of the run
  await expect(plate(page).or(selectWarning(page)).first()).toBeVisible()
  if (run === 'outside') {
    await slider(page).press('End')
    await expect(page.getByTestId('map-run-spoken')).toContainText('Outside')
  }
  return component
}

async function pickCurrentRunInSelect(page: Page) {
  await page.getByRole('button', { name: 'Select task run' }).click()
  // The first is that of the current runs
  await page.locator('.map-control-panel').getByRole('button').first().click()
}

/**
 * The share of the levels of the key, and of the colour scale, with nothing
 * over them
 */
const measureLegend = (page: Page) =>
  page.evaluate(() => {
    function share(element: Element | null, inside = element): number {
      if (!element || !inside) return 0
      const { left, top, width, height } = element.getBoundingClientRect()
      let seen = 0
      for (let x = 0; x < 10; x++) {
        for (let y = 0; y < 5; y++) {
          const hit = document.elementFromPoint(
            left + ((x + 0.5) * width) / 10,
            top + ((y + 0.5) * height) / 5,
          )
          if (inside.contains(hit)) seen++
        }
      }
      return seen / 50
    }
    const levels = [...document.querySelectorAll('.threshold-key__level')]
    const shares = levels.map((level) =>
      share(level.querySelector('.threshold-key__entry') ?? level, level),
    )
    return {
      levels: shares.reduce((sum, part) => sum + part, 0) / levels.length,
      colours: share(document.querySelector('.map__colour-bar')),
    }
  })

/** The plate is either over none of the legend, or left to the select */
async function expectLegendUncovered(page: Page) {
  // Where the run is said can still change while the map settles
  await expect(async () => {
    if (!(await plate(page).isVisible())) {
      await expect(selectWarning(page)).toHaveText('Not current', {
        timeout: 100,
      })
      return
    }
    await expect(selectWarning(page)).toHaveCount(0, { timeout: 100 })
    const above = (await plate(page).boundingBox())!
    const below = (await page.locator('.map-legend__plate').boundingBox())!
    expect(above.y + above.height).toBeLessThanOrEqual(below.y)
  }).toPass()
}

// What is in view on next, and more: with the toolbar as it is, the select of
// the run in it
for (const { size, levels, least } of [
  { size: [900, 260], levels: [1, 3], least: { levels: 1, colours: 1 } },
  { size: [560, 240], levels: [1, 3], least: { levels: 1, colours: 0.6 } },
  { size: [400, 300], levels: [1, 3], least: { levels: 1, colours: 1 } },
  { size: [400, 260], levels: [1], least: { levels: 1, colours: 1 } },
  // The toolbar has three rows here, and covers part of the legend
  { size: [400, 260], levels: [3], least: { levels: 0.3, colours: 0.5 } },
  { size: [320, 300], levels: [1, 3], least: { levels: 1, colours: 1 } },
]) {
  for (const count of levels) {
    for (const run of ['older', 'outside'] as const) {
      test(`shows the levels and colours on a map of ${size.join(' by ')}, ${count} crossed, ${run} run`, async ({
        mount,
        page,
      }) => {
        await openSized(mount, page, size, { levels: count }, run)
        await expect
          .poll(async () => (await measureLegend(page)).levels)
          .toBeGreaterThanOrEqual(least.levels)
        await expect
          .poll(async () => (await measureLegend(page)).colours)
          .toBeGreaterThanOrEqual(least.colours)
        await expectLegendUncovered(page)
      })
    }
  }
}

for (const [size, isPlate] of [
  [[900, 260], true],
  [[400, 300], false],
  [[400, 420], true],
  [[560, 240], false],
  [[560, 420], true],
  [[320, 220], false],
] as const) {
  test(`says the run ${isPlate ? 'on the plate' : 'in the select'} on a map of ${size.join(' by ')}`, async ({
    mount,
    page,
  }) => {
    await openSized(mount, page, [...size])
    await expect(plate(page)).toBeVisible({ visible: isPlate })
    await expect(selectWarning(page)).toHaveCount(isPlate ? 0 : 1)
  })
}

// The size of the legend must not follow from where the run is said
for (const size of [
  [400, 340],
  [400, 370],
  [560, 310],
  [900, 260],
]) {
  test(`keeps the run in its place on a map of ${size.join(' by ')}`, async ({
    mount,
    page,
  }) => {
    await openSized(mount, page, size, { levels: 3 }, 'outside')
    await page.waitForTimeout(500)
    const changes = await page.evaluate(async () => {
      let count = 0
      const observer = new MutationObserver((all) => (count += all.length))
      for (const selector of [
        '[data-testid="map-run"]',
        '.map-legend__plate',
      ]) {
        observer.observe(document.querySelector(selector)!, {
          attributeFilter: ['class'],
        })
      }
      await new Promise((done) => setTimeout(done, 500))
      observer.disconnect()
      return count
    })
    expect(changes).toBe(0)
  })
}

test('keeps the toolbar as it was when the select warns', async ({
  mount,
  page,
}) => {
  await openSized(mount, page, [400, 300])
  const select = page.getByRole('button', { name: 'Select task run' })
  await expect(selectWarning(page)).toHaveText('Not current')
  await expect(select).toHaveAccessibleDescription('Not current')
  const warned = (await select.boundingBox())!
  await page.evaluate(() => {
    const warning = document.querySelector<HTMLElement>(
      '[data-testid="run-select-warning"]',
    )!
    warning.style.display = 'none'
    warning.previousElementSibling!.classList.remove('tw:invisible')
  })
  expect(await select.boundingBox()).toEqual(warned)
})

test('names a what-if in the select where the plate has no room', async ({
  mount,
  page,
}) => {
  await openSized(mount, page, [400, 300], {}, 'whatIf')
  await expect(plate(page)).toBeHidden()
  await expect(selectWarning(page)).toHaveText('Spill at the weir')
})

test('goes back to the current run by picking it in the select', async ({
  mount,
  page,
}) => {
  await openSized(mount, page, [400, 300])
  await pickCurrentRunInSelect(page)
  await expect(selectWarning(page)).toHaveCount(0)
  await expect(plate(page)).toBeHidden()
  await expect(legend(page)).toHaveCount(0)
  await expect(follow(page)).toHaveAttribute('aria-pressed', 'true')
})

test('does not warn in the select of a run that the picture is not of', async ({
  mount,
  page,
}) => {
  await openSized(mount, page, [400, 300])
  // The picture of the older run is on the map
  await page.waitForTimeout(800)
  await page.evaluate(() => Object.assign(window, { storyPictures: 'wait' }))
  await pickCurrentRunInSelect(page)
  // The select names the current run, while the map still shows the older one
  await expect(selectWarning(page)).toHaveCount(0)
  await expect(legend(page)).toContainText('Non-current · T0')
  await expect(legend(page)).toBeInViewport({ ratio: 0.9 })

  await page.evaluate(() => {
    Object.assign(window, { storyPictures: undefined })
    window.dispatchEvent(new Event('story-answer'))
  })
  await expect(legend(page)).toHaveCount(0)
  await expect(selectWarning(page)).toHaveCount(0)
})

test('keeps the keyboard at the map when a resize takes the plate away', async ({
  mount,
  page,
}) => {
  const component = await openSized(mount, page, [900, 420])
  await showCurrent(page).focus()
  await component.update({ width: 400, height: 300 })
  await expect(plate(page)).toBeHidden()
  await expect(page.locator('.maplibregl-canvas')).toBeFocused()
})

test('leaves the run in the legend where there is no select of it', async ({
  mount,
  page,
}) => {
  await openSized(mount, page, [320, 220], { levels: 3 })
  await press(page, 'Pick a place')
  await expect(
    page.getByRole('button', { name: 'Select task run' }),
  ).toHaveCount(0)
  await expect(plate(page)).toBeHidden()
  await expect(legend(page)).toContainText('Non-current · T0')
  const key = (await page.locator('.threshold-key').boundingBox())!
  const run = (await legend(page).boundingBox())!
  const colours = (await page.locator('.map-legend__colours').boundingBox())!
  expect(run.y).toBeGreaterThan(key.y)
  expect(colours.y).toBeGreaterThan(run.y)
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
