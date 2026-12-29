import { expect, test, type Locator, type Page } from '@playwright/test'
import type { SsdStoryServer } from '../../src/components/ssd/ssdStoryServer'
import { expectNoViolations } from './axe'

const story = 'ssd/SchematicStatusDisplay'
const now = '2026-12-29T18:00:00Z'

type ServerWindow = Window & { ssdServer: SsdStoryServer }
type Mount = (id: string, props?: object) => Promise<Locator>

const line = (page: Page) => page.getByTestId('ssd-status')
const says = (page: Page) => line(page).getByRole('status')
const drawing = (page: Page) => page.locator('schematic-status-display #time')
const svg = (page: Page) => page.locator('schematic-status-display > svg')
const spinner = (page: Page) => page.locator('.overlay-spinner')
const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

const set = (page: Page, change: Partial<SsdStoryServer>) =>
  page.evaluate(
    (change) =>
      void Object.assign(
        (globalThis as unknown as ServerWindow).ssdServer,
        change,
      ),
    change,
  )
const answer = (page: Page, isReversed = false) =>
  page.evaluate(
    (isReversed) =>
      (globalThis as unknown as ServerWindow).ssdServer.answer(isReversed),
    isReversed,
  )
/** The times that were asked for: hours of today, or `latest` */
const asked = (page: Page, panel?: string) =>
  page.evaluate(
    (panel) =>
      (globalThis as unknown as ServerWindow).ssdServer.requests
        .filter(({ request }) => request === 'GetDisplay')
        .filter((request) => !panel || request.panel === panel)
        .map(({ time }) => (time === 'latest' ? time : time.slice(11, 13))),
    panel,
  )
const lastAsked = async (page: Page) => (await asked(page)).at(-1)
const caches = (page: Page) =>
  page.evaluate(() =>
    (globalThis as unknown as ServerWindow).ssdServer.requests
      .filter(({ request }) => request === 'GetDisplay')
      .map(({ cache }) => cache),
  )

/** Another tab is in front, or this one again */
const setVisible = (page: Page, isVisible: boolean) =>
  page.evaluate(
    (state) => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => state,
      })
      document.dispatchEvent(new Event('visibilitychange'))
    },
    isVisible ? 'visible' : 'hidden',
  )

/** The page is hidden and visible again, after a while */
async function comeBack(page: Page, ms = 15_000) {
  await setVisible(page, false)
  await page.clock.fastForward(ms)
  await setVisible(page, true)
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(now) })
})

test.describe('a schematic with a time slider', () => {
  const open = async (mount: Mount, page: Page, props: object = {}) => {
    await mount(`${story}/Default`, props)
    await expect(drawing(page)).toContainText(
      (props as { panel?: string }).panel === 'pumps' ? 'latest' : 'T18:00',
    )
  }

  test('loads once at the start and says nothing', async ({ mount, page }) => {
    await open(mount, page)
    await page.waitForTimeout(1500)
    expect(await asked(page)).toEqual(['18'])
    await expect(line(page)).toHaveText('')
    expect(await line(page).evaluate((el) => el.clientHeight)).toBe(0)
    await expect(spinner(page)).toBeHidden()
  })

  test('says which time it could not load and which one it shows', async ({
    mount,
    page,
  }) => {
    await open(mount, page)
    await set(page, { drawings: 'fail' })
    await press(page, 'Next time step')
    await expect(says(page)).toHaveText(
      'Could not load 19:00. Still showing 18:00.',
    )
    await expect(says(page)).toHaveAttribute('aria-live', 'polite')
    await expect(drawing(page)).toContainText('T18:00')
    await page.waitForTimeout(700)
    await expect(spinner(page)).toBeHidden()

    // Back at the time that is drawn there is nothing to say
    await set(page, { drawings: 'ok' })
    await press(page, 'Previous time step')
    await expect(says(page)).toHaveText('')

    await set(page, { drawings: 'fail' })
    await press(page, 'Next time step')
    await expect(says(page)).toContainText('Could not load 19:00.')
    await set(page, { drawings: 'ok' })
    await press(page, 'Retry')
    await expect(says(page)).toHaveText('')
    await expect(drawing(page)).toContainText('T19:00')
  })

  test('says it in German', async ({ mount, page }) => {
    await open(mount, page, { locale: 'de' })
    await set(page, { drawings: 'fail' })
    await press(page, 'Drawings fail')
    await page.getByRole('slider').press('ArrowRight')
    await expect(says(page)).toHaveText(
      '19:00 konnte nicht geladen werden. Angezeigt wird weiterhin 18:00.',
    )
  })

  test('says it when the server never answers', async ({ mount, page }) => {
    await open(mount, page)
    await set(page, { drawings: 'wait' })
    await press(page, 'Next time step')
    await expect(spinner(page)).toBeVisible()
    await page.clock.fastForward(61_000)
    await expect(says(page)).toHaveText(
      'Could not load 19:00. Still showing 18:00.',
    )
    await expect(spinner(page)).toBeHidden()
  })

  test('offers no Retry while another time loads', async ({ mount, page }) => {
    await open(mount, page)
    await set(page, { drawings: 'fail' })
    await press(page, 'Next time step')
    const retry = page.getByRole('button', { name: 'Retry' })
    await expect(retry).toBeVisible()
    await set(page, { drawings: 'wait' })
    await press(page, 'Next time step')
    await expect(retry).toHaveCount(0)
    await expect(says(page)).toContainText('Still showing 18:00.')
    await expect.poll(() => lastAsked(page)).toBe('20')
    await answer(page)
    await expect(says(page)).toHaveText('')
  })

  test('says it when the list of drawings never comes', async ({
    mount,
    page,
  }) => {
    await mount(`${story}/Default`, { server: { list: 'wait' } })
    await page.clock.fastForward(61_000)
    await expect(says(page)).toContainText(
      'Could not load the list of drawings.',
    )
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  })

  test('shows no drawing of another panel', async ({ mount, page }) => {
    await open(mount, page)
    await set(page, { drawings: 'fail' })
    await press(page, 'canal')
    await expect(says(page)).toHaveText('Could not load the drawing.')
    await expect(svg(page)).toHaveCount(0)
    expect(await asked(page, 'canal')).toEqual(['18'])
  })

  test('never draws a late answer', async ({ mount, page }) => {
    await open(mount, page)
    await set(page, { drawings: 'wait' })
    await press(page, 'Next time step')
    await expect.poll(() => lastAsked(page)).toBe('19')
    await press(page, 'Next time step')
    await expect.poll(() => lastAsked(page)).toBe('20')
    await answer(page, true)
    await expect(drawing(page)).toContainText('T20:00')
    await page.waitForTimeout(300)
    await expect(drawing(page)).toContainText('T20:00')
  })

  test('says that the list of drawings failed, until it has loaded', async ({
    mount,
    page,
  }) => {
    await mount(`${story}/Default`, { server: { list: 'fail' } })
    await expect(says(page)).toHaveText(
      'Could not load the list of drawings. Showing the latest.',
    )
    await expect(drawing(page)).toContainText('latest')
    await set(page, { list: 'ok' })
    await press(page, 'Retry')
    await expect(says(page)).toHaveText('')
    await expect(drawing(page)).toContainText('T18:00')
  })

  test('keeps the focus at the display when Retry goes', async ({
    mount,
    page,
  }) => {
    await open(mount, page)
    await set(page, { drawings: 'fail' })
    await press(page, 'Next time step')
    await expect(says(page)).toContainText('Could not load')
    await set(page, { drawings: 'ok' })
    await page.getByRole('button', { name: 'Retry' }).focus()
    await page.keyboard.press('Enter')
    await expect(says(page)).toHaveText('')
    const isInDisplay = () =>
      page.evaluate(
        () =>
          !!document.activeElement?.querySelector('schematic-status-display'),
      )
    expect(await isInDisplay()).toBe(true)
  })

  test.describe('a click', () => {
    const alerts = (page: Page) => page.getByRole('alert')

    test('that fails gives one alert', async ({ mount, page }) => {
      const clicks = { LEFTSINGLECLICK: 'fail', WEBOCDASHBOARD: 'fail' }
      await open(mount, page, { server: { clicks } })
      await page.locator('#gate rect').click()
      await expect(alerts(page)).toHaveCount(1)
      await expect(alerts(page)).toContainText('gate-1')
      await page.waitForTimeout(300)
      await expect(alerts(page)).toHaveCount(1)
      await page.locator('#gate rect').click()
      await expect(alerts(page)).toHaveCount(2)
    })

    test('without an answer does not count for the next one', async ({
      mount,
      page,
    }) => {
      const gate = page.locator('#gate rect')
      await open(mount, page, {
        server: { clicks: { LEFTSINGLECLICK: 'fail', WEBOCDASHBOARD: 'wait' } },
      })
      await gate.click()
      await page.waitForTimeout(300)
      // This one works: what failed is not the other half of the first click
      await set(page, {
        clicks: { LEFTSINGLECLICK: 'works', WEBOCDASHBOARD: 'fail' },
      })
      await gate.click()
      await expect(page.getByTestId('opened')).toHaveText('gate-1')
      await page.waitForTimeout(300)
      await expect(alerts(page)).toHaveCount(0)
      // The first one has failed when its answer does not come
      await page.clock.fastForward(61_000)
      await expect(alerts(page)).toHaveCount(1)
    })

    for (const [works, fails] of [
      ['LEFTSINGLECLICK', 'WEBOCDASHBOARD'],
      ['WEBOCDASHBOARD', 'LEFTSINGLECLICK'],
    ]) {
      test(`that works as ${works} gives none`, async ({ mount, page }) => {
        const clicks = { [works]: 'works', [fails]: 'fail' }
        await open(mount, page, { server: { clicks } })
        await page.locator('#gate rect').click()
        await expect(page.getByTestId('opened')).toHaveText('gate-1')
        await page.waitForTimeout(300)
        await expect(alerts(page)).toHaveCount(0)
      })
    }
  })

  test.describe('the regular refresh', () => {
    test('loads a display without dates again, from the server', async ({
      mount,
      page,
    }) => {
      await open(mount, page, { panel: 'pumps' })
      await expect(drawing(page)).toHaveText('latest #1')
      await set(page, { drawings: 'wait' })
      await comeBack(page)
      await expect.poll(() => asked(page)).toEqual(['latest', 'latest'])
      // No spinner and no blinking while the next one loads
      await page.waitForTimeout(800)
      await expect(spinner(page)).toBeHidden()
      await expect(drawing(page)).toHaveText('latest #1')
      await answer(page)
      await expect(drawing(page)).toHaveText('latest #2')
      expect(await caches(page)).toEqual(['reload', 'reload'])

      await set(page, { drawings: 'ok' })
      await page.clock.fastForward(300_000)
      await expect(drawing(page)).toHaveText(/latest #[3-5]/)
    })

    test('says that the drawing is not refreshed', async ({ mount, page }) => {
      await open(mount, page, { panel: 'pumps' })
      await set(page, { drawings: 'fail' })
      await comeBack(page)
      await expect(says(page)).toHaveText(
        'Could not refresh. This drawing was loaded at 18:00.',
      )
      await expect(drawing(page)).toHaveText('latest #1')
      await set(page, { drawings: 'ok' })
      await comeBack(page)
      await expect(says(page)).toHaveText('')
    })

    test('says the day of a drawing that is not refreshed for long', async ({
      mount,
      page,
    }) => {
      await open(mount, page, { panel: 'pumps' })
      await set(page, { drawings: 'fail' })
      await comeBack(page)
      await expect(says(page)).toContainText('loaded at 18:00.')
      await page.clock.fastForward('25:00:00')
      await expect(says(page)).toHaveText(
        'Could not refresh. This drawing was loaded at Dec 29, 18:00.',
      )
    })

    test('tells that a drawing is old while the next one loads', async ({
      mount,
      page,
    }) => {
      await open(mount, page, { panel: 'pumps' })
      await set(page, { drawings: 'wait' })
      await comeBack(page, 3 * 3_600_000)
      await expect(says(page)).toHaveText('This drawing was loaded at 18:00.')
      await expect(page.getByRole('button', { name: 'Retry' })).toHaveCount(0)
      await answer(page)
      await expect(says(page)).toHaveText('')
    })

    test('of a fixed time is every five minutes', async ({ mount, page }) => {
      await open(mount, page)
      await press(page, 'Previous time step')
      await expect(drawing(page)).toContainText('T17:00')
      for (let minute = 1; minute <= 4; minute++) {
        await page.clock.fastForward(60_000)
        await page.waitForTimeout(100)
      }
      expect(await asked(page)).toEqual(['18', '17'])
      await page.clock.fastForward(60_000)
      await page.clock.fastForward(5000)
      await expect.poll(() => asked(page)).toEqual(['18', '17', '17'])
    })

    test('loads again when the display goes back to now', async ({
      mount,
      page,
    }) => {
      await open(mount, page)
      const follow = page.getByRole('button', { name: /^Follow/ })
      // At the same time, but not following it
      await follow.click()
      await page.clock.fastForward(15_000)
      expect(await asked(page)).toEqual(['18'])
      await follow.click()
      await expect.poll(() => asked(page)).toEqual(['18', '18'])
    })
  })

  test.describe('the view', () => {
    const transform = (page: Page) =>
      svg(page).locator('> g').getAttribute('transform')
    const zoomIn = async (page: Page) => {
      await svg(page).hover()
      await page.mouse.wheel(0, -400)
      await expect.poll(() => transform(page)).toMatch(/scale\((?!1\))/)
      return transform(page)
    }

    test('stays zoomed over a refresh and a time step', async ({
      mount,
      page,
    }) => {
      await open(mount, page, { zoom: true })
      const zoomed = await zoomIn(page)
      await press(page, 'Next time step')
      await expect(drawing(page)).toContainText('T19:00')
      expect(await transform(page)).toBe(zoomed)
      await comeBack(page)
      await expect(drawing(page)).toContainText('T19:00:00Z #3')
      expect(await transform(page)).toBe(zoomed)

      // And goes on from there
      await svg(page).hover()
      await page.mouse.wheel(0, 100)
      await expect.poll(() => transform(page)).not.toBe(zoomed)

      // Not for a drawing of another size
      await zoomIn(page)
      await set(page, { size: [700, 300] })
      await press(page, 'Next time step')
      await expect(drawing(page)).toContainText('T20:00')
      expect(await transform(page)).toBeNull()
    })

    test('starts fresh for another panel', async ({ mount, page }) => {
      await open(mount, page, { zoom: true })
      await zoomIn(page)
      await press(page, 'canal')
      await expect(svg(page).getByText('canal')).toBeVisible()
      expect(await transform(page)).toBeNull()
    })

    test('keeps the scroll place, and the focus on an object', async ({
      mount,
      page,
    }) => {
      await open(mount, page, { width: 500, height: 400 })
      const scroller = page.locator('.ssd-container')
      const place = () => scroller.evaluate((el) => el.scrollLeft)
      await scroller.evaluate((el) => el.scrollTo(150, 0))
      expect(await place()).toBe(150)
      await page.locator('#gate').focus()
      const former = await place()
      await comeBack(page)
      await expect(drawing(page)).toContainText('#2')
      await expect(page.locator('#gate')).toBeFocused()
      expect(await place()).toBe(former)
    })
  })

  test('the drawing does not move for the line when there is room', async ({
    mount,
    page,
  }) => {
    await open(mount, page, { width: 900, height: 500 })
    const box = () => svg(page).locator('rect').first().boundingBox()
    const former = await box()
    await set(page, { drawings: 'fail' })
    await press(page, 'Next time step')
    await expect(says(page)).toContainText('Could not load')
    expect(await box()).toEqual(former)
  })

  test('the line does not cover a drawing that fills the display', async ({
    mount,
    page,
  }) => {
    await open(mount, page, { width: 900, height: 280 })
    await set(page, { drawings: 'fail' })
    await press(page, 'Next time step')
    await expect(says(page)).toContainText('Could not load')
    const top = async (locator: Locator) => (await locator.boundingBox())!
    await expect
      .poll(async () => (await top(svg(page).locator('rect').first())).y)
      .toBeGreaterThanOrEqual(
        await top(line(page)).then(({ y, height }) => y + height - 1),
      )
  })

  test('playing waits for a slow server', async ({ mount, page }) => {
    await open(mount, page)
    await set(page, { drawings: 'wait' })
    const slider = page.getByRole('slider')
    await press(page, 'Play')
    await expect.poll(() => asked(page)).toEqual(['18', '19'])
    await page.waitForTimeout(2500)
    await expect(slider).toHaveValue('13')
    expect(await asked(page)).toEqual(['18', '19'])
    await answer(page)
    await expect(drawing(page)).toContainText('T19:00')
    await expect.poll(() => asked(page)).toEqual(['18', '19', '20'])
    await answer(page)
    await expect(drawing(page)).toContainText('T20:00')

    // A failure does not stop it either
    await set(page, { drawings: 'fail' })
    await expect.poll(() => asked(page)).toContain('22')
  })

  test('holding the step button draws on the way', async ({ mount, page }) => {
    await open(mount, page, { server: { delay: 400 } })
    const step = page.getByRole('button', { name: 'Previous time step' })
    const onTheWay = new Set<string>()
    for (let count = 0; count < 12; count++) {
      await step.click()
      await page.waitForTimeout(100)
      onTheWay.add((await drawing(page).textContent())!.slice(11, 13))
    }
    // Not only the first one: the drawing follows while the time changes
    expect(onTheWay.size).toBeGreaterThan(1)
    const times = await asked(page)
    expect(times.length).toBeLessThan(9)
    await expect(drawing(page)).toContainText('T06:00')
    // Each request that was sent has got to answer
    await expect(drawing(page)).toContainText(`#${(await asked(page)).length}`)
  })
})

test.describe('schematics in a dashboard with one time', () => {
  const panels = (page: Page) => page.getByTestId('dashboard-panel')
  const open = async (mount: Mount, page: Page, props: object = {}) => {
    await mount(`${story}/InDashboard`, props)
    await expect(panels(page).first().locator('#time')).toContainText('T18:00')
  }

  test('says that the time is outside the dates', async ({ mount, page }) => {
    await open(mount, page)
    const first = panels(page).first()
    const slider = page.getByRole('slider')
    await slider.press('End')
    await expect(first.locator('#time')).toContainText('latest')
    await expect(first.getByRole('status')).toHaveText(
      'No drawing for Dec 31, 00:00. Showing the latest.',
    )
    await expect(first.getByRole('button', { name: 'Retry' })).toHaveCount(0)
    // The one without dates always shows the latest
    await expect(panels(page).nth(1).getByRole('status')).toHaveText('')

    await slider.press('PageDown')
    await expect(first.getByRole('status')).toHaveText('')
  })

  test('says the day that the latest drawing was loaded, after midnight', async ({
    mount,
    page,
  }) => {
    await open(mount, page)
    const first = panels(page).first()
    const slider = page.getByRole('slider')
    await slider.press('End')
    await expect(first.locator('#time')).toContainText('latest')
    await set(page, { drawings: 'fail' })
    await slider.press('PageDown')
    const status = first.getByRole('status')
    await expect(status).toContainText('Still showing the one loaded at 18:00.')
    await page.clock.fastForward('06:10:00')
    await expect(status).toContainText('loaded at Dec 29, 18:00.')
  })

  test('loads the latest once for a display without dates', async ({
    mount,
    page,
  }) => {
    await open(mount, page)
    await page.waitForTimeout(1500)
    expect(await asked(page, 'river')).toEqual(['18'])
    expect(await asked(page, 'pumps')).toEqual(['latest'])
  })

  test('playing goes on, and the drawing follows as the server can', async ({
    mount,
    page,
  }) => {
    await open(mount, page)
    await set(page, { delay: 1600 })
    await press(page, 'Play')
    const time = panels(page).first().locator('#time')
    // As the map does: the time does not wait, the picture is behind it
    await expect(time).toContainText('T19:00')
    await expect(time).toContainText(/T2[0-2]:00/)
    await press(page, 'Pause')
  })

  test('loads from the server again when the dashboard goes back to now', async ({
    mount,
    page,
  }) => {
    await open(mount, page, { panels: ['river'] })
    expect(await caches(page)).toEqual(['reload'])
    const follow = page.getByRole('button', { name: /^Follow/ })
    await follow.click()
    await page.clock.fastForward(15_000)
    expect(await asked(page)).toEqual(['18'])
    await follow.click()
    await expect.poll(() => asked(page)).toEqual(['18', '18'])
  })

  test('refreshes the panels one after the other', async ({ mount, page }) => {
    await open(mount, page, { panels: ['river', 'canal', 'pumps'] })
    await page.clock.fastForward(60_000)
    for (let second = 0; second < 5; second++) await page.clock.runFor(1000)
    const times = await page.evaluate(() =>
      (globalThis as unknown as ServerWindow).ssdServer.requests
        .filter(({ request }) => request === 'GetDisplay')
        .slice(3)
        .map(({ at }) => at),
    )
    expect(times).toHaveLength(3)
    const [first, second, third] = times.toSorted((a, b) => a - b)
    expect(second - first).toBeGreaterThanOrEqual(400)
    expect(third - second).toBeGreaterThanOrEqual(400)
  })

  test('a covered panel does not play along', async ({ mount, page }) => {
    await open(mount, page, { panels: ['river', 'canal'] })
    await press(page, 'Enlarge river')
    await press(page, 'Play')
    await expect.poll(async () => (await asked(page, 'river')).length).toBe(3)
    await press(page, 'Pause')
    const last = await asked(page, 'river').then((times) => times.at(-1))
    expect(await asked(page, 'canal')).toEqual(['18'])
    await press(page, 'Restore river')
    await expect.poll(() => asked(page, 'canal')).toEqual(['18', last])
  })

  test('does not refresh a panel that is covered, until it is seen', async ({
    mount,
    page,
  }) => {
    await open(mount, page)
    await press(page, 'Enlarge river')
    await comeBack(page)
    await expect.poll(() => asked(page, 'river')).toEqual(['18', '18'])
    expect(await asked(page, 'pumps')).toEqual(['latest'])
    await press(page, 'Restore river')
    await expect.poll(() => asked(page, 'pumps')).toEqual(['latest', 'latest'])
  })
})

for (const theme of ['light', 'dark']) {
  test(`has no accessibility violations: ${theme}`, async ({ mount, page }) => {
    await mount(`${story}/Default`, { theme })
    await expect(drawing(page)).toContainText('T18:00')
    await set(page, { drawings: 'fail' })
    await press(page, 'Next time step')
    await expect(says(page)).toContainText('Could not load')
    await expectNoViolations(page, '[data-testid="ssd-status"]')
  })
}
