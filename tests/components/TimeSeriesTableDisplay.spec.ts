import { test, expect, type Locator, type Page } from '@playwright/test'

// The table as a display has it: made from the configuration of the display
// and filled with what the web service answers, in the window that hides it
// when the user goes to the chart

const story = 'table/TimeSeriesTableDisplay/FromDisplay'
const start = Date.UTC(2025, 2, 1)
const tenMinutes = 10 * 60_000
const rowCount = 400
/** The time of FEWS: three minutes after a row in the middle */
const now = start + 200 * tenMinutes + 3 * 60_000
const rowAfterNow = start + 201 * tenMinutes
/** How FEWS gives the unit of each series; "-" is a parameter without one */
const units: Record<string, string | undefined> = {
  'level-north': 'm',
  'level-south': 'm',
  rainfall: 'mm',
  index: '-',
}

function piDate(time: number) {
  const [date, rest] = new Date(time).toISOString().split('T')
  return { date, time: rest.slice(0, 8) }
}

function timeSeriesAnswer(key: string) {
  return {
    version: '1.34',
    timeZone: '0.0',
    timeSeries: [
      {
        header: {
          type: 'instantaneous',
          moduleInstanceId: 'Import',
          locationId: key,
          parameterId: 'P',
          timeStep: { unit: 'second', multiplier: '600' },
          startDate: piDate(start),
          endDate: piDate(start + (rowCount - 1) * tenMinutes),
          missVal: '-999.0',
          stationName: key,
          units: units[key],
        },
        events: Array.from({ length: rowCount }, (_, row) => ({
          ...piDate(start + row * tenMinutes),
          value: (1 + (row % 50) / 100).toFixed(2),
          flag: '0',
        })),
      },
    ],
  }
}

interface Answers {
  /** Answers wait for this; all of them, or that of one series */
  hold?: Promise<void>
  held?: string
  /** A series the web service has an error for */
  failing?: string
}

/** Answers the web service; what it does can be changed while the test runs */
async function answerRequests(
  page: Page,
  hold?: Promise<void>,
  held?: string,
): Promise<Answers> {
  const answers: Answers = { hold, held }
  await page.route('**/test-fews/**', async (route) => {
    const url = new URL(route.request().url())
    const key = url.searchParams.get('series')
    if (url.pathname.endsWith('/systemtime')) {
      return route.fulfill({ body: new Date(now).toISOString() })
    }
    if (!url.pathname.endsWith('/timeseries') || !key) {
      return route.fulfill({ json: {} })
    }
    if (key === answers.held || answers.held === 'all') await answers.hold
    if (key === answers.failing) return route.fulfill({ status: 500 })
    return route.fulfill({ json: timeSeriesAnswer(key) })
  })
  return answers
}

function groupNames(component: Locator) {
  return component.locator('thead .table-header-name--group')
}

function header(component: Locator, key: string) {
  return component.locator(`thead th[data-column-id="${key}"]`).last()
}

/** The name a header shows; its cell also holds the text of its tooltip */
function name(component: Locator, key: string) {
  return header(component, key).locator(
    '.table-header-name, .table-column-header__name',
  )
}

function viewport(component: Locator) {
  return component.locator('.ui-table__viewport')
}

/** Waits until the table has stopped scrolling and gives where it is */
async function settledScrollTop(component: Locator) {
  let previous = -1
  await expect
    .poll(async () => {
      const current = await viewport(component).evaluate(
        (element) => element.scrollTop,
      )
      const settled = current === previous
      previous = current
      return settled
    })
    .toBe(true)
  return previous
}

/** Waits until the table stands at a position: it is put back after it is shown */
function expectScrollTop(component: Locator, expected: number) {
  return expect
    .poll(() => viewport(component).evaluate((element) => element.scrollTop))
    .toBe(expected)
}

function row(component: Locator, time: number) {
  return component.locator(
    `tbody tr[data-row-id="${new Date(time).toISOString()}"]`,
  )
}

test.describe('the table of a display', () => {
  test('shows the units the web service gives with the time series', async ({
    mount,
    page,
  }) => {
    await answerRequests(page)
    const component = await mount(story)

    // A group for the series that share their name and their unit
    await expect(groupNames(component)).toHaveText(['Level[m]'])
    await expect(name(component, 'level-north')).toHaveText('North')
    await expect(name(component, 'rainfall')).toHaveText('Rainfall [mm]')
    // No unit: no empty brackets and no dash
    await expect(name(component, 'index')).toHaveText('Index')

    // The full name and the value in the tooltip of a cell have it too
    await name(component, 'level-north').hover()
    await expect(page.getByRole('tooltip')).toHaveText('Level North [m]')
    const value = (key: string) =>
      component.locator(`tbody td[data-column-id="${key}"] .value`).first()
    await page.mouse.move(0, 0)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await value('rainfall').hover()
    await expect(page.getByRole('tooltip')).toContainText(/\d\.\d\d mm/)
    await page.mouse.move(0, 0)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await value('index').hover()
    await expect(page.getByRole('tooltip')).toContainText(/\d\.\d\d/)
    await expect(page.getByRole('tooltip')).not.toContainText(/\d\.\d\d -/)
  })

  test('keeps a group in one piece while its units arrive', async ({
    mount,
    page,
  }) => {
    let release = () => {}
    const hold = new Promise<void>((resolve) => (release = resolve))
    await answerRequests(page, hold, 'level-south')
    const component = await mount(story)

    // One of the two levels has answered: the group has its unit and both
    await expect(groupNames(component)).toHaveText(['Level[m]'])
    await expect(name(component, 'level-south')).toHaveText('South')
    await expect(name(component, 'level-north')).toHaveText('North')

    release()
    await expect(
      component.locator('tbody td[data-column-id="level-south"] .value'),
    ).not.toHaveCount(0)
    await expect(groupNames(component)).toHaveText(['Level[m]'])
  })

  test('keeps the group in one piece when the tab is left during the first load', async ({
    mount,
    page,
  }) => {
    let release = () => {}
    const hold = new Promise<void>((resolve) => (release = resolve))
    await answerRequests(page, hold, 'level-south')
    const component = await mount(story)
    await expect(groupNames(component)).toHaveText(['Level[m]'])
    await expect(name(component, 'level-south')).toHaveText('South')

    // Every name the header of the level without an answer has from now on
    await page.evaluate(() => {
      const seen = new Set<string>()
      ;(window as unknown as { seenNames: Set<string> }).seenNames = seen
      const read = () => {
        const header = [
          ...document.querySelectorAll(
            'thead th[data-column-id="level-south"]',
          ),
        ].at(-1)
        const text = header
          ?.querySelector('.table-header-name, .table-column-header__name')
          ?.textContent?.trim()
        if (text) seen.add(text)
      }
      new MutationObserver(read).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      })
    })

    // To the chart and back while one series has not answered yet
    await component.getByTestId('chart').click()
    await expect(viewport(component)).toBeHidden()
    await page.waitForTimeout(300)
    await component.getByTestId('table').click()
    await expect(viewport(component)).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(groupNames(component)).toHaveText(['Level[m]'])

    release()
    await expect(
      component.locator('tbody td[data-column-id="level-south"] .value'),
    ).not.toHaveCount(0)
    await expect(groupNames(component)).toHaveText(['Level[m]'])
    const seen = await page.evaluate(() => [
      ...(window as unknown as { seenNames: Set<string> }).seenNames,
    ])
    expect(seen.filter((text) => text !== 'South')).toEqual([])
  })

  test('stands where the user left it after going to the chart and back', async ({
    mount,
    page,
  }) => {
    await answerRequests(page)
    const component = await mount(story)
    // It opens at Now, in the middle of its rows
    const last = rowAfterNow
    await expect(row(component, last)).toBeInViewport()
    const opened = await settledScrollTop(component)
    expect(opened).toBeGreaterThan(0)

    // Not moved by the user: it opens there again
    await component.getByTestId('chart').click()
    await expect(viewport(component)).toBeHidden()
    await component.getByTestId('table').click()
    await expectScrollTop(component, opened)
    await expect(row(component, last)).toBeInViewport()

    // Moved by the user: it stands where they left it
    await component.locator('thead').hover()
    await page.mouse.wheel(0, -2000)
    const left = await settledScrollTop(component)
    expect(left).toBeLessThan(opened)
    expect(left).toBeGreaterThan(0)
    await component.getByTestId('chart').click()
    await expect(viewport(component)).toBeHidden()
    await component.getByTestId('table').click()
    await expect(viewport(component)).toBeVisible()
    await expectScrollTop(component, left)
  })

  test('opens at a time that was selected while the chart was shown', async ({
    mount,
    page,
  }) => {
    await answerRequests(page)
    const selected = start + 100 * tenMinutes
    const component = await mount(story, {
      selectTime: new Date(selected).toISOString(),
    })
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await settledScrollTop(component)
    await expect(row(component, selected)).toHaveCount(0)

    await component.getByTestId('chart').click()
    await expect(viewport(component)).toBeHidden()
    await component.getByTestId('select-time').click()
    await component.getByTestId('table').click()
    await expect(row(component, selected)).toBeInViewport()
  })

  test('has its rows when the answers arrive while the chart is shown', async ({
    mount,
    page,
  }) => {
    let release = () => {}
    const hold = new Promise<void>((resolve) => (release = resolve))
    await answerRequests(page, hold, 'all')
    const component = await mount(story)
    await expect(header(component, 'rainfall')).toBeVisible()

    await component.getByTestId('chart').click()
    await expect(viewport(component)).toBeHidden()
    release()
    await page.waitForTimeout(1000)
    await component.getByTestId('table').click()
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await expect(component.getByText('No rows')).toHaveCount(0)
  })

  test('keeps its headers when a refresh brings the same units', async ({
    mount,
    page,
  }) => {
    const answers = await answerRequests(page)
    // One of the two levels has no answer, now and at every refresh
    answers.failing = 'level-south'
    const component = await mount(story)
    await expect(
      component.locator('tbody td[data-column-id="level-north"] .value'),
    ).not.toHaveCount(0)

    // The first load is over: the level without an answer has no unit
    const names = () =>
      Promise.all(
        ['level-north', 'level-south', 'rainfall'].map((key) =>
          name(component, key).textContent(),
        ),
      )
    const loaded = ['Level North [m]', 'Level South', 'Rainfall [mm]']
    await expect.poll(names).toEqual(loaded)
    await expect(groupNames(component)).toHaveCount(0)
    const height = (await component.locator('thead').boundingBox())!.height

    // While a refresh is going on, and after it
    let release = () => {}
    answers.hold = new Promise<void>((resolve) => (release = resolve))
    answers.held = 'all'
    const requested = page.waitForRequest(/timeseries\?series=level-north/)
    await component.getByTestId('refresh').click()
    await requested
    await page.waitForTimeout(500)
    expect(await names()).toEqual(loaded)
    await expect(groupNames(component)).toHaveCount(0)
    expect((await component.locator('thead').boundingBox())!.height).toBe(
      height,
    )

    const answered = page.waitForResponse(/timeseries\?series=rainfall/)
    release()
    await answered
    await page.waitForTimeout(500)
    expect(await names()).toEqual(loaded)
    await expect(groupNames(component)).toHaveCount(0)
  })
})
