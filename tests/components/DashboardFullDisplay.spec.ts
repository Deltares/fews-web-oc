import { test, expect, type Locator, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'
import { mapTimes, mockDashboardWebService } from './dashboardMocks'

const story = 'dashboard/DashboardDisplay/FullDisplay'
const dashboardPath = '/topology/story/node/story-dashboard-node/dashboard'
const mapPath = '/topology/story/node/coast/map/currents'
const names = {
  chart: 'River overview · Charts',
  dynamicReport: 'River overview · Dynamic report',
  report: 'Bulletin',
  map: 'Coast',
}

type Mount = (story: string, props?: object) => Promise<Locator>

async function mountDashboard(mount: Mount, props: object = {}) {
  const component = await mount(story, props)
  const openName = (name: string) => ({
    name: `Open ${name} in full display`,
    exact: true,
  })
  const open = (name: string) => component.getByRole('button', openName(name))
  /** The button, or else what the menu of the panel has for it */
  const openFullDisplay = async (name: string) => {
    const button = open(name)
    const menu = component.getByRole('button', { name: `More for ${name}` })
    await expect(button.or(menu).first()).toBeVisible()
    if (await button.isVisible()) return button.click()
    await menu.click()
    return component.getByRole('menuitem', openName(name)).click()
  }
  const route = component.getByTestId('route')
  const slider = component.getByRole('slider')
  const follow = component.getByRole('button', { name: /^Follow/ })
  const backLink = component.getByRole('link', {
    name: 'Back to Story dashboard',
  })
  return { component, open, openFullDisplay, route, slider, follow, backLink }
}

/** The time of the slider as it is written in the URL */
async function sliderTime(slider: Locator): Promise<string> {
  const index = Number(await slider.inputValue())
  return new Date(mapTimes[index]).toISOString()
}

function query(time?: string, dashboard = 'story-dashboard-node'): string {
  const ids = dashboard.split('/').map((id) => `dashboard=${id}`)
  return `?${[...ids, ...(time ? [`time=${time}`] : [])].join('&')}`
}

test.describe('the full display of a dashboard panel', () => {
  test.beforeEach(async ({ page }) => {
    await mockDashboardWebService(page)
  })

  test('opens the display that matches the panel, not the default of the node', async ({
    mount,
  }) => {
    const { openFullDisplay, route, component } = await mountDashboard(mount)
    await expect(route).toHaveText(dashboardPath)

    // The node has charts and a dynamic report: each panel opens its own
    await openFullDisplay(names.dynamicReport)
    await expect(route).toHaveText(
      `/topology/story/node/river-overview/dynamicreport${query()}`,
    )
    await component.getByRole('button', { name: 'Browser back' }).click()
    await openFullDisplay(names.chart)
    await expect(route).toHaveText(
      `/topology/story/node/river-overview/series/plot-1${query()}`,
    )
    await component.getByRole('button', { name: 'Browser back' }).click()
    await openFullDisplay(names.report)
    await expect(route).toHaveText(
      `/topology/story/node/bulletin/reports${query()}`,
    )
  })

  test('opens the report with the analysis time that was chosen in the panel, and without one when none was', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { reportOlder: true })
    const { openFullDisplay, route, component } = await mountDashboard(mount)
    const reports = '/topology/story/node/bulletin/reports'

    // No choice: the full display decides itself which report is current
    await openFullDisplay(names.report)
    await expect(route).toHaveText(`${reports}${query()}`)
    await component.getByRole('button', { name: 'Browser back' }).click()

    // The older report, chosen in the panel
    await component.getByRole('combobox', { name: 'Analysis time' }).click()
    await page.getByRole('option', { name: /24 Dec 2026/ }).click()
    await openFullDisplay(names.report)
    const chosen =
      'report=Bulletin&analysisTime=2026-12-24T00:00:00Z&taskRunId=run-0&reportId=0'
    await expect(route).toHaveText(`${reports}?${chosen}&${query().slice(1)}`)

    // Back in the dashboard the panel starts with its default
    await component.getByRole('button', { name: 'Browser back' }).click()
    await expect(route).toHaveText(dashboardPath)
    await openFullDisplay(names.report)
    await expect(route).toHaveText(`${reports}${query()}`)
  })

  test('opens the map with its layer', async ({ mount }) => {
    const { openFullDisplay, route } = await mountDashboard(mount)
    await openFullDisplay(names.map)
    await expect(route).toHaveText(`${mapPath}${query()}`)
  })

  test('opens the chart with the plot that is selected', async ({
    mount,
    page,
  }) => {
    const { openFullDisplay, route, component } = await mountDashboard(mount)
    await component
      .getByRole('button', { name: 'Display 1', exact: true })
      .click()
    await page.getByRole('option', { name: 'Display 2' }).click()
    await openFullDisplay(names.chart)
    await expect(route).toHaveText(
      `/topology/story/node/river-overview/series/plot-2${query()}`,
    )
  })

  test('addresses a leaf together with its parent where the dashboard is', async ({
    mount,
  }) => {
    const { openFullDisplay, route } = await mountDashboard(mount, {
      leafButtons: true,
    })
    await openFullDisplay(names.report)
    await expect(route).toHaveText(
      `/topology/story/node/north/bulletin/reports${query(undefined, 'south/story-dashboard-node')}`,
    )
  })

  test('a panel whose node has no such display has no button', async ({
    mount,
  }) => {
    const { open } = await mountDashboard(mount, { chartsDisplay: false })
    await expect(open(names.dynamicReport)).toBeVisible()
    await expect(open(names.chart)).toHaveCount(0)
  })

  test('works with the keyboard, next to the enlarge button', async ({
    mount,
    page,
  }) => {
    const { open, route, component } = await mountDashboard(mount)
    await open(names.dynamicReport).focus()
    await page.keyboard.press('Tab')
    await expect(
      component.getByRole('button', { name: `Enlarge ${names.dynamicReport}` }),
    ).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(route).toHaveText(
      `/topology/story/node/river-overview/dynamicreport${query()}`,
    )
  })

  test('takes the selected time along, and back', async ({ mount }) => {
    const {
      component,
      open,
      openFullDisplay,
      route,
      slider,
      follow,
      backLink,
    } = await mountDashboard(mount)
    const next = component.getByRole('button', { name: 'Next time step' })
    await expect(follow).toHaveAttribute('aria-pressed', 'true')
    await component.getByRole('button', { name: 'Previous time step' }).click()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    const dashboardTime = await sliderTime(slider)

    await openFullDisplay(names.map)
    await expect(route).toHaveText(`${mapPath}${query(dashboardTime)}`)
    // The full display shows the time of the dashboard and does not follow
    await expect(next).toBeVisible()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    expect(await sliderTime(slider)).toBe(dashboardTime)

    // Another time is chosen in the full display: the dashboard takes it over
    await component.getByRole('button', { name: 'Previous time step' }).click()
    const displayTime = await sliderTime(slider)
    expect(displayTime).not.toBe(dashboardTime)
    await expect(backLink).toHaveText('Story dashboard')
    await backLink.click()
    await expect(route).toHaveText(`${dashboardPath}?time=${displayTime}`)
    await expect(open(names.map)).toBeVisible()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    expect(await sliderTime(slider)).toBe(displayTime)
  })

  test('the back button of the browser returns to the time of the dashboard', async ({
    mount,
  }) => {
    const { component, open, openFullDisplay, route, slider, follow } =
      await mountDashboard(mount)
    await component.getByRole('button', { name: 'Previous time step' }).click()
    const dashboardTime = await sliderTime(slider)
    await openFullDisplay(names.map)
    await expect(route).toHaveText(`${mapPath}${query(dashboardTime)}`)
    await component.getByRole('button', { name: 'Previous time step' }).click()

    await component.getByRole('button', { name: 'Browser back' }).click()
    await expect(route).toHaveText(`${dashboardPath}?time=${dashboardTime}`)
    await expect(open(names.map)).toBeVisible()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    expect(await sliderTime(slider)).toBe(dashboardTime)
  })

  test('following the current time stays on, there and back', async ({
    mount,
  }) => {
    const { component, openFullDisplay, route, follow, backLink } =
      await mountDashboard(mount)
    await expect(follow).toHaveAttribute('aria-pressed', 'true')
    await openFullDisplay(names.map)
    await expect(route).toHaveText(`${mapPath}${query()}`)
    await expect(
      component.getByRole('button', { name: 'Next time step' }),
    ).toBeVisible()
    await expect(follow).toHaveAttribute('aria-pressed', 'true')
    await backLink.click()
    await expect(route).toHaveText(dashboardPath)
    await expect(follow).toHaveAttribute('aria-pressed', 'true')
  })

  test('the way back and the time survive a reload of the full display', async ({
    mount,
  }) => {
    const time = new Date(mapTimes[5]).toISOString()
    const { slider, follow, backLink, route } = await mountDashboard(mount, {
      path: `${mapPath}${query(time)}`,
    })
    await expect(backLink).toBeVisible()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    expect(await sliderTime(slider)).toBe(time)
    await backLink.click()
    await expect(route).toHaveText(`${dashboardPath}?time=${time}`)
  })

  test('open and straight back gives the time the dashboard had, not the nearest date', async ({
    mount,
  }) => {
    // Between two dates of the dashboard
    const time = '2026-12-25T08:30:00.000Z'
    const { component, open, openFullDisplay, route, slider, backLink } =
      await mountDashboard(mount, { path: `${dashboardPath}?time=${time}` })
    await expect(open(names.map)).toBeVisible()
    expect(await sliderTime(slider)).toBe(new Date(mapTimes[8]).toISOString())
    await expect(
      component.getByTestId('slider-requested-unavailable'),
    ).toBeVisible()

    await openFullDisplay(names.map)
    await expect(route).toHaveText(`${mapPath}${query(time)}`)
    await expect(component.getByRole('slider')).toHaveValue('8')
    await backLink.click()
    await expect(route).toHaveText(`${dashboardPath}?time=${time}`)
  })

  test('a time out of range: slider, map and way back agree', async ({
    mount,
    page,
  }) => {
    const time = '2026-12-20T00:00:00.000Z'
    const requests: string[] = []
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (/getmap/i.test(url.search)) {
        requests.push(url.searchParams.get('time') ?? '')
      }
    })
    const { component, slider, backLink, route } = await mountDashboard(mount, {
      path: `${mapPath}${query(time)}`,
    })
    // The first date of the map, and the map asks for that date
    await expect(slider).toHaveValue('0')
    await expect(
      component.getByTestId('slider-requested-unavailable'),
    ).toHaveText(/^20 Dec 2026, .* is not available here$/)
    await expect
      .poll(() => requests.length, { timeout: 10_000 })
      .toBeGreaterThan(0)
    expect(
      requests.every(
        (value) =>
          new Date(value).getTime() === new Date(mapTimes[0]).getTime(),
      ),
    ).toBe(true)
    // The way back keeps what was asked for
    await backLink.click()
    await expect(route).toHaveText(`${dashboardPath}?time=${time}`)
  })

  test('the URL has the chosen time, and none while following', async ({
    mount,
    page,
  }) => {
    const time = new Date(mapTimes[5]).toISOString()
    const { component, slider, follow, route } = await mountDashboard(mount, {
      path: `${mapPath}${query(time)}`,
    })
    const next = component.getByRole('button', { name: 'Next time step' })
    const routes: string[] = []
    await route.evaluate((element) => {
      const seen: string[] = []
      ;(globalThis as any).storyRoutes = seen
      new MutationObserver(() => seen.push(element.textContent ?? '')).observe(
        element,
        { childList: true, characterData: true, subtree: true },
      )
    })

    // Chosen with the keyboard: the URL follows when the slider rests, and
    // the focus stays where it is
    await next.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(route).toHaveText(
      `${mapPath}${query(new Date(mapTimes[7]).toISOString())}`,
    )
    await expect(next).toBeFocused()
    routes.push(...(await page.evaluate(() => (globalThis as any).storyRoutes)))
    // Once, not for each step
    expect(routes).toHaveLength(1)

    // Not while it plays; when it stops
    await component.getByRole('button', { name: 'Play', exact: true }).click()
    await expect.poll(() => slider.inputValue()).not.toBe('7')
    await expect(route).toHaveText(
      `${mapPath}${query(new Date(mapTimes[7]).toISOString())}`,
    )
    await component.getByRole('button', { name: 'Pause' }).click()
    const stopped = await sliderTime(slider)
    await expect(route).toHaveText(`${mapPath}${query(stopped)}`)

    // Following the current time has no time in the URL
    await follow.click()
    await expect(route).toHaveText(`${mapPath}${query()}`)
    // And the time again when one is chosen
    await component.getByRole('button', { name: 'Previous time step' }).click()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    const again = await sliderTime(slider)
    await expect(route).toHaveText(`${mapPath}${query(again)}`)
  })

  test('browser back within the map shows the time of the URL', async ({
    mount,
  }) => {
    const first = new Date(mapTimes[5]).toISOString()
    const second = new Date(mapTimes[7]).toISOString()
    const { component, slider, route } = await mountDashboard(mount, {
      path: `${mapPath}${query(first)}`,
    })
    const next = component.getByRole('button', { name: 'Next time step' })
    await expect(next).toBeVisible()
    expect(await sliderTime(slider)).toBe(first)
    // A click on a location: another entry in the history, the same map
    await component.getByRole('button', { name: 'Location' }).click()
    const locationPath = `${mapPath}/location/buoy`
    await expect(route).toHaveText(`${locationPath}${query(first)}`)
    await next.click()
    await next.click()
    await expect(route).toHaveText(`${locationPath}${query(second)}`)

    await component.getByRole('button', { name: 'Browser back' }).click()
    await expect(route).toHaveText(`${mapPath}${query(first)}`)
    await expect.poll(() => sliderTime(slider)).toBe(first)
    // And it stays so: the map does not write its former time back
    await component.page().waitForTimeout(800)
    await expect(route).toHaveText(`${mapPath}${query(first)}`)
    expect(await sliderTime(slider)).toBe(first)
  })

  for (const slowLayer of ['currents', 'waves'] as const) {
    test(`two maps with other time steps show the time of the URL, ${slowLayer} last`, async ({
      mount,
      page,
    }) => {
      await page.unrouteAll()
      await mockDashboardWebService(page, { slowLayer })
      // The hourly map has this time, the six-hourly map has not
      const time = new Date(mapTimes[8]).toISOString()
      const mapRequests = new Map<string, string[]>()
      page.on('request', (request) => {
        const url = new URL(request.url())
        if (!/getmap/i.test(url.search)) return
        const layer = url.searchParams.get('layers') ?? ''
        const asked = new Date(url.searchParams.get('time') ?? '')
        mapRequests.set(layer, [
          ...(mapRequests.get(layer) ?? []),
          asked.toISOString(),
        ])
      })
      const { component, slider, route } = await mountDashboard(mount, {
        path: `${dashboardPath}?time=${time}`,
        twoMaps: true,
      })
      await expect(
        component.getByRole('region', { name: 'Open sea', exact: true }),
      ).toBeVisible()
      // Both layers have answered: the slider has the dates of both
      await expect(slider).toHaveAttribute('max', '23', {
        timeout: 10_000,
      })
      await expect.poll(() => sliderTime(slider)).toBe(time)
      await expect(
        component.getByTestId('slider-requested-unavailable'),
      ).toHaveCount(0)
      // The hourly map asks for that time, whatever answered first
      await expect
        .poll(() => mapRequests.get('currents')?.at(-1), { timeout: 10_000 })
        .toBe(time)
      await page.waitForTimeout(800)
      expect(await sliderTime(slider)).toBe(time)
      await expect(route).toHaveText(`${dashboardPath}?time=${time}`)
    })
  }

  // The view of a display is used again for the next node
  const node = '/topology/story/node'
  for (const { name, from, to, isElsewhere, options, storyProps } of [
    {
      name: 'map',
      from: mapPath,
      to: `${node}/sea/map/waves`,
      // Every six hours: it does not have the time
      isElsewhere: true,
      options: {},
      storyProps: {},
    },
    {
      name: 'dashboard',
      from: dashboardPath,
      to: `${node}/other-dashboard-node/dashboard`,
      isElsewhere: false,
      options: {},
      storyProps: {},
    },
    {
      name: 'dynamic report',
      from: `${node}/river-overview/dynamicreport`,
      to: `${node}/river-south/dynamicreport`,
      isElsewhere: false,
      options: { reportTimes: true },
      storyProps: { realDisplays: true },
    },
    {
      name: 'schematic',
      from: `${node}/pumps/ssd/pumps`,
      to: `${node}/pumps-south/ssd`,
      isElsewhere: false,
      options: {},
      storyProps: { realDisplays: true },
    },
  ]) {
    test(`the time of the URL goes along to another node, until now is followed: ${name}`, async ({
      mount,
      page,
    }) => {
      await mockDashboardWebService(page, options)
      const time = new Date(mapTimes[5]).toISOString()
      const { component, follow, route } = await mountDashboard(mount, {
        ...storyProps,
        path: `${from}?time=${time}`,
      })
      const notAvailable = component.getByTestId('slider-requested-unavailable')
      const otherNode = component.getByRole('button', { name: 'Other node' })
      const back = component.getByRole('button', { name: 'Browser back' })
      const target = `${to}?time=${time}`
      await expect(follow).toHaveAttribute('aria-pressed', 'false')

      // A click in the navigation, which has no time in its link
      await otherNode.click()
      await expect(route).toHaveText(target)
      await expect(follow).toHaveAttribute('aria-pressed', 'false')
      await expect(notAvailable).toHaveCount(isElsewhere ? 1 : 0)

      // One step back is the node before: there is no extra entry
      await back.click()
      await expect(route).toHaveText(`${from}?time=${time}`)
      await component.getByRole('button', { name: 'Browser forward' }).click()
      await expect(route).toHaveText(target)
      await expect(follow).toHaveAttribute('aria-pressed', 'false')

      // Following now ends it, also in the URL
      await follow.click()
      await expect(route).toHaveText(to)
      await otherNode.click()
      await expect(route).toHaveText(from)
      await expect(follow).toHaveAttribute('aria-pressed', 'true')
      await page.waitForTimeout(600)
      await expect(route).toHaveText(from)
      await expect(follow).toHaveAttribute('aria-pressed', 'true')
    })
  }

  for (const isChosenByHand of [false, true]) {
    const origin = isChosenByHand ? 'chosen by hand' : 'of the URL'
    test(`a time ${origin} goes along past a map without times, and the next map asks its layer once`, async ({
      mount,
      page,
    }) => {
      const asked: string[] = []
      page.on('request', (request) => {
        const { searchParams } = new URL(request.url())
        if (!/getmap/i.test(searchParams.get('request') ?? '')) return
        if (searchParams.get('layers') !== 'waves') return
        asked.push(new Date(searchParams.get('time') ?? '').toISOString())
      })
      const time = new Date(mapTimes[5]).toISOString()
      const start = new Date(mapTimes[4]).toISOString()
      const { component, slider, follow, route } = await mountDashboard(mount, {
        path: `${mapPath}?time=${isChosenByHand ? start : time}`,
      })
      await expect(slider).toHaveValue(isChosenByHand ? '4' : '5')
      if (isChosenByHand) {
        await component.getByRole('button', { name: 'Next time step' }).click()
      }
      await expect(route).toHaveText(`${mapPath}?time=${time}`)

      await component
        .getByRole('button', { name: 'Map without a layer' })
        .click()
      await expect(slider).toHaveCount(0)
      await expect(route).toHaveText(`${node}/webcam/map?time=${time}`)

      // A map for every six hours: the nearest of its times
      const nearest = new Date(mapTimes[6]).toISOString()
      await component.getByRole('button', { name: 'Other node' }).click()
      await expect(slider).toHaveValue('1')
      await expect(follow).toHaveAttribute('aria-pressed', 'false')
      await expect(route).toHaveText(`${node}/sea/map/waves?time=${time}`)
      await expect.poll(() => asked).toEqual([nearest])
      await page.waitForTimeout(800)
      expect(asked).toEqual([nearest])
    })
  }

  test('a time chosen by hand stays through back and forward between maps with other time steps', async ({
    mount,
    page,
  }) => {
    const { component, slider, follow, route } = await mountDashboard(mount, {
      path: `${mapPath}?time=${new Date(mapTimes[3]).toISOString()}`,
    })
    const chosen = `${mapPath}?time=${new Date(mapTimes[5]).toISOString()}`
    // The chosen time goes along; this map shows the nearest one it has
    const other = `${node}/sea/map/waves?time=${new Date(mapTimes[5]).toISOString()}`
    const next = component.getByRole('button', { name: 'Next time step' })
    await expect(slider).toHaveValue('3')
    await next.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(route).toHaveText(chosen)

    // A map for every six hours: the nearest of its four times
    await component.getByRole('button', { name: 'Other node' }).click()
    await expect(route).toHaveText(other)
    await expect(slider).toHaveAttribute('max', '3')
    await expect(slider).toHaveValue('1')
    await expect(follow).toHaveAttribute('aria-pressed', 'false')

    await component.getByRole('button', { name: 'Browser back' }).click()
    await expect(route).toHaveText(chosen)
    await expect(slider).toHaveAttribute('max', '23')
    await expect(slider).toHaveValue('5')

    // Forward: still the time the user chose, not the current time
    await component.getByRole('button', { name: 'Browser forward' }).click()
    await expect(route).toHaveText(other)
    await expect(slider).toHaveAttribute('max', '3')
    await page.waitForTimeout(600)
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    await expect(slider).toHaveValue('1')
    await expect(route).toHaveText(other)
  })

  // Each display is a view of its own
  const paths = {
    map: mapPath,
    dashboard: dashboardPath,
    charts: `${node}/river-overview/series`,
    report: `${node}/river-overview/dynamicreport`,
    schematic: `${node}/pumps/ssd/pumps`,
  }
  type Display = keyof typeof paths

  /** The displays at a time that is chosen by hand in the first one */
  async function chooseIn(
    mount: Mount,
    page: Page,
    first: Display,
    links: string[],
  ) {
    await mockDashboardWebService(page, { reportTimes: true, ssdTimes: true })
    const mounted = await mountDashboard(mount, {
      realDisplays: true,
      path: paths[first],
      links,
    })
    const { component, slider, follow, route } = mounted
    await expect(slider).toHaveValue('10')
    await component.getByRole('button', { name: 'Previous time step' }).click()
    const time = new Date(mapTimes[9]).toISOString()
    await expect(route).toHaveText(`${paths[first]}?time=${time}`)
    const goTo = (path: string) =>
      component.getByRole('button', { name: path, exact: true }).click()
    const expectAt = async (display: Display) => {
      if (display === 'charts') {
        await expect(route).toHaveText(paths.charts)
        return
      }
      await expect(route).toHaveText(`${paths[display]}?time=${time}`)
      await expect(slider).toHaveValue('9')
      await expect(follow).toHaveAttribute('aria-pressed', 'false')
    }
    return { ...mounted, time, goTo, expectAt }
  }

  const visits: [Display, Display, Display][] = [
    ['map', 'dashboard', 'map'],
    ['map', 'charts', 'map'],
    ['dashboard', 'map', 'report'],
    ['report', 'schematic', 'dashboard'],
  ]
  for (const [first, second, third] of visits) {
    test(`the chosen time goes along: ${first}, ${second}, ${third}`, async ({
      mount,
      page,
    }) => {
      const { component, slider, follow, route, goTo, expectAt } =
        await chooseIn(mount, page, first, [paths[second], paths[third]])
      await goTo(paths[second])
      await expectAt(second)
      await goTo(paths[third])
      await expectAt(third)

      // No extra entries in the history
      const back = component.getByRole('button', { name: 'Browser back' })
      await back.click()
      await expectAt(second)
      await back.click()
      await expectAt(first)
      const forward = component.getByRole('button', { name: 'Browser forward' })
      await forward.click()
      await expectAt(second)
      await forward.click()
      await expectAt(third)

      // Following now ends it, for all of them
      await follow.click()
      await expect(route).toHaveText(paths[third])
      await goTo(paths[second])
      await expect(route).toHaveText(paths[second])
      if (second !== 'charts') {
        await expect(slider).toHaveValue('10')
        await expect(follow).toHaveAttribute('aria-pressed', 'true')
      }
    })
  }

  test('the time in the address of the next display wins', async ({
    mount,
    page,
  }) => {
    const own = `${dashboardPath}?time=${new Date(mapTimes[3]).toISOString()}`
    const { slider, route, goTo } = await chooseIn(mount, page, 'map', [own])
    await goTo(own)
    await expect(slider).toHaveValue('3')
    await expect(route).toHaveText(own)
  })

  test('the time that goes along is the chosen one, not the nearest one in between', async ({
    mount,
    page,
  }) => {
    const waves = `${node}/sea/map/waves`
    const { component, slider, goTo, expectAt, route, time } = await chooseIn(
      mount,
      page,
      'map',
      [waves, dashboardPath],
    )
    await goTo(waves)
    await expect(slider).toHaveAttribute('max', '3')
    await expect(route).toHaveText(`${waves}?time=${time}`)
    await expect(
      component.getByTestId('slider-requested-unavailable'),
    ).toBeVisible()
    await page.waitForTimeout(600)
    await goTo(dashboardPath)
    await expectAt('dashboard')
  })

  const loads: Record<string, RegExp> = {
    map: /request=getmap/i,
    dashboard: /request=getmap/i,
    report: /dynamicreportdisplays(?!.*capabilities)/i,
    schematic: /request=getdisplay/i,
  }
  for (const display of ['map', 'dashboard', 'report', 'schematic'] as const) {
    test(`opens at the chosen time and loads only that: ${display}`, async ({
      mount,
      page,
    }) => {
      const first = display === 'map' ? 'dashboard' : 'map'
      // Between two of its times: it loads the nearest one
      const between = `${paths.charts}?time=2026-12-25T07:50:00.000Z`
      const { slider, goTo } = await chooseIn(mount, page, first, [
        between,
        paths[display],
      ])
      await goTo(between)
      await expect(slider).toHaveCount(0)
      const asked: string[] = []
      page.on('request', (request) => {
        if (!loads[display].test(request.url())) return
        const time = new URL(request.url()).searchParams.get('time') ?? ''
        asked.push(new Date(time).toISOString())
      })
      await goTo(paths[display])
      await expect(slider).toHaveValue('8')
      const nearest = new Date(mapTimes[8]).toISOString()
      await expect.poll(() => asked).toEqual([nearest])
      await page.waitForTimeout(1000)
      expect(asked).toEqual([nearest])
    })
  }

  for (const display of ['map', 'dashboard', 'report', 'schematic'] as const) {
    const other = display === 'map' ? 'dashboard' : 'map'
    /** The display, following the current time, with a link to another one */
    async function follows(mount: Mount, page: Page) {
      await mockDashboardWebService(page, {
        reportTimes: true,
        ssdTimes: true,
      })
      const mounted = await mountDashboard(mount, {
        realDisplays: true,
        path: paths[display],
        links: [paths[other]],
      })
      const { component, slider } = mounted
      await expect(slider).toHaveValue('10')
      const goOn = () =>
        component
          .getByRole('button', { name: paths[other], exact: true })
          .click()
      const play = component.getByRole('button', { name: 'Play', exact: true })
      return { ...mounted, goOn, play }
    }

    test(`playing chooses no time: ${display}`, async ({ mount, page }) => {
      const { slider, follow, route, goOn, play } = await follows(mount, page)
      await play.click()
      await expect(slider).not.toHaveValue('10')
      await goOn()
      await expect(slider).toHaveValue('10')
      await expect(follow).toHaveAttribute('aria-pressed', 'true')
      await expect(route).toHaveText(paths[other])
    })

    test(`playing keeps the time that was chosen before: ${display}`, async ({
      mount,
      page,
    }) => {
      const { component, slider, route, goOn, play } = await follows(
        mount,
        page,
      )
      await component
        .getByRole('button', { name: 'Previous time step' })
        .click()
      const time = new Date(mapTimes[9]).toISOString()
      await expect(route).toHaveText(`${paths[display]}?time=${time}`)
      await play.click()
      await expect(slider).not.toHaveValue('9')
      await goOn()
      await expect(route).toHaveText(`${paths[other]}?time=${time}`)
      await expect(slider).toHaveValue('9')
    })

    test(`following off chooses no time: ${display}`, async ({
      mount,
      page,
    }) => {
      const { slider, follow, route, goOn } = await follows(mount, page)
      await follow.click()
      await expect(follow).toHaveAttribute('aria-pressed', 'false')
      await page.waitForTimeout(800)
      await expect(route).toHaveText(paths[display])
      await goOn()
      await expect(follow).toHaveAttribute('aria-pressed', 'true')
      await expect(route).toHaveText(paths[other])
      await expect(slider).toHaveValue('10')
    })
  }

  test('a time in the address of a dynamic report without times does no harm', async ({
    mount,
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    const time = new Date(mapTimes[5]).toISOString()
    const report = `${paths.report}?time=${time}`
    const { component, slider, route } = await mountDashboard(mount, {
      realDisplays: true,
      path: report,
      links: [paths.map],
    })
    await expect(
      component.getByText('All rivers are below the first level.'),
    ).toBeVisible()
    await expect(slider).toHaveCount(0)
    await expect(
      component.getByTestId('slider-requested-unavailable'),
    ).toHaveCount(0)
    await page.waitForTimeout(800)
    await expect(route).toHaveText(report)
    await component
      .getByRole('button', { name: paths.map, exact: true })
      .click()
    await expect(route).toHaveText(`${paths.map}?time=${time}`)
    await expect(slider).toHaveValue('5')
    expect(errors).toEqual([])
  })

  test('there is no way back without a dashboard, or to a node that is none', async ({
    mount,
  }) => {
    const { component, openFullDisplay, backLink } = await mountDashboard(mount)
    await expect(backLink).toHaveCount(0)
    await openFullDisplay(names.map)
    await expect(backLink).toBeVisible()
    // The user goes elsewhere: the URL no longer names the dashboard
    await component.getByRole('button', { name: 'Elsewhere' }).click()
    await expect(backLink).toHaveCount(0)
  })

  test('a node that is not a dashboard is not offered as the way back', async ({
    mount,
  }) => {
    const { backLink, route } = await mountDashboard(mount, {
      path: `${mapPath}${query(undefined, 'bulletin')}`,
    })
    await expect(route).toHaveText(`${mapPath}${query(undefined, 'bulletin')}`)
    await expect(backLink).toHaveCount(0)
  })

  for (const theme of ['light', 'dark']) {
    test(`the way back has no accessibility violations, ${theme}`, async ({
      mount,
      page,
    }) => {
      const { backLink } = await mountDashboard(mount, {
        theme,
        path: `/topology/story/node/bulletin/reports${query()}`,
      })
      await expect(backLink).toBeVisible()
      await expectNoViolations(page, '[data-testid="dashboard-back-link"]')
    })
  }
})
