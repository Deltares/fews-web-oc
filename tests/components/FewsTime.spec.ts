import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectDate, leaveDate, typeDate } from './dateField'

// FEWS replays a day of more than a year before the clock of the computer
const FEWS_NOW = '2025-11-14T08:31:00Z'

test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' })

const template = {
  id: 'template',
  name: 'Template',
  properties: [{ id: 'from', type: 'dateTime', name: 'From' }],
}

/** Answers the requests; the time of FEWS only after `answer` */
async function mockFews(
  page: Page,
  {
    log = 'messages',
    now = FEWS_NOW,
  }: { log?: 'messages' | 'empty' | 'failing'; now?: string } = {},
) {
  const asked: URL[] = []
  let answer!: (status?: number) => void
  const time = new Promise<number>((resolve) => {
    answer = (status = 200) => resolve(status)
  })
  await page.route('**/test-fews/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.includes('systemtime')) {
      return route.fulfill({ status: await time, body: now })
    }
    asked.push(url)
    if (url.pathname.includes('logdisplay')) {
      const logs = ['2025-11-14T07:00:00Z', '2025-11-13T07:00:00Z'].map(
        (entryTime, i) => ({
          id: `log-${i}`,
          taskRunId: `task-${i}`,
          text: `Message ${i + 1}`,
          level: 'INFO',
          code: 'Import',
          entryTime,
        }),
      )
      if (log === 'failing') return route.fulfill({ status: 500 })
      return route.fulfill({ json: { logs: log === 'empty' ? [] : logs } })
    }
    if (url.pathname.includes('whatiftemplates')) {
      return route.fulfill({ json: { whatIfTemplates: [template] } })
    }
    if (url.pathname.includes('whatifscenarios')) {
      return route.fulfill({ json: { whatIfScenarioDescriptors: [] } })
    }
    if (url.pathname.includes('forecasttimes')) {
      return route.fulfill({
        json: {
          selectedTimeZero: url.searchParams.get('timeZero'),
          previousTimeZeros: [],
          nextTimeZeros: [],
          valid: true,
        },
      })
    }
    if (url.pathname.includes('timeseries')) {
      return route.fulfill({ json: { timeSeries: [] } })
    }
    return route.fulfill({ status: 404 })
  })
  const requests = (part: string) =>
    asked.filter((url) => url.pathname.includes(part))
  return { answer, requests }
}

/** The year of the date-time property of the what-if form */
const fromYear = (component: Locator) =>
  component
    .getByRole('group', { name: 'From' })
    .getByRole('spinbutton', { name: 'year' })

/** The days of the moments a request asks for */
const days = (url: URL, ...names: string[]) =>
  names.map((name) => url.searchParams.get(name)?.slice(0, 10))

test('log display: the last days of FEWS, with its Today', async ({
  mount,
  page,
}) => {
  const fews = await mockFews(page)
  const component = await mount('services/useNowDefault/FewsTime/LogDisplay')
  const date = component.getByRole('textbox', { name: 'Date' })
  await expect(date).toHaveValue('')
  // Nothing is asked for while the time is not known
  await page.waitForTimeout(800)
  expect(fews.requests('logdisplay')).toHaveLength(0)

  // Every number of messages that is shown, also shortly
  const total = component.getByText('Total:').locator('+ span')
  await expect(total).toHaveText('…')
  await total.evaluate((element) => {
    const shown: string[] = []
    Object.assign(window, { shownTotals: shown })
    new MutationObserver(() => shown.push(element.textContent!.trim())).observe(
      element,
      {
        characterData: true,
        childList: true,
        subtree: true,
      },
    )
  })

  fews.answer()
  await expect(total).toHaveText('2')
  expect(
    await page.evaluate(
      () => (window as unknown as { shownTotals: string[] }).shownTotals,
    ),
  ).not.toContain('0')
  await expect(component.getByText('Today', { exact: true })).toBeVisible()
  await expect(component.getByText('Yesterday', { exact: true })).toBeVisible()
  expect(fews.requests('logdisplay')).toHaveLength(1)
  expect(days(fews.requests('logdisplay')[0], 'startTime', 'endTime')).toEqual([
    '2025-11-12',
    '2025-11-14',
  ])
  await expect(date).toHaveValue(/2025/)
  await page.screenshot({ path: test.info().outputPath('log-display.png') })
})

for (const log of ['empty', 'failing'] as const) {
  test(`log display: no messages with a log that is ${log}, not loading for ever`, async ({
    mount,
    page,
  }) => {
    const fews = await mockFews(page, { log })
    const component = await mount('services/useNowDefault/FewsTime/LogDisplay')
    const total = component.getByText('Total:').locator('+ span')
    await expect(total).toHaveText('…')

    fews.answer()
    await expect(total).toHaveText('0')
    expect(fews.requests('logdisplay')).toHaveLength(1)
  })
}

test('log display: waits 5 seconds at most, and follows a late answer', async ({
  mount,
  page,
}) => {
  await page.clock.install()
  const fews = await mockFews(page)
  const component = await mount('services/useNowDefault/FewsTime/LogDisplay')
  // Loading, and no number of messages yet
  await expect(component.getByText('…', { exact: true })).toBeVisible()
  await expect(
    component.getByRole('button', { name: 'Refresh' }),
  ).toHaveAttribute('aria-busy', 'true')
  expect(fews.requests('logdisplay')).toHaveLength(0)

  await page.clock.fastForward(5_000)
  const year = await page.evaluate(() => new Date().getFullYear())
  await expect.poll(() => fews.requests('logdisplay').length).toBe(1)
  expect(days(fews.requests('logdisplay')[0], 'endTime')[0]).toMatch(
    String(year),
  )

  fews.answer()
  await expect.poll(() => fews.requests('logdisplay').length).toBe(2)
  expect(days(fews.requests('logdisplay')[1], 'startTime', 'endTime')).toEqual([
    '2025-11-12',
    '2025-11-14',
  ])
})

test('a request for the time without an answer is given up', async ({
  mount,
  page,
}) => {
  await page.clock.install()
  await mockFews(page)
  const failed: string[] = []
  page.on('requestfailed', (request) => failed.push(request.url()))
  const component = await mount('services/useNowDefault/FewsTime/LogDisplay')
  await expect(component.getByRole('button', { name: 'Refresh' })).toBeVisible()

  await page.clock.fastForward(20_000)
  expect(failed.filter((url) => url.includes('systemtime'))).toHaveLength(0)
  await page.clock.fastForward(10_000)
  await expect
    .poll(() => failed.filter((url) => url.includes('systemtime')).length)
    .toBe(1)
})

test('log panel: the last day before the FEWS time', async ({
  mount,
  page,
}) => {
  const fews = await mockFews(page)
  const component = await mount('services/useNowDefault/FewsTime/LogSidePanel')
  await page.waitForTimeout(800)
  expect(fews.requests('logdisplay')).toHaveLength(0)

  fews.answer()
  await expect(component.getByText('Today', { exact: true })).toBeVisible()
  expect(fews.requests('logdisplay')).toHaveLength(1)
  expect(days(fews.requests('logdisplay')[0], 'startTime', 'endTime')).toEqual([
    '2025-11-13',
    '2025-11-14',
  ])
  // A little after now, for a message that was just posted
  expect(fews.requests('logdisplay')[0].searchParams.get('endTime')).toMatch(
    /^2025-11-14T08:31:0[5-9]Z$/,
  )
  await page.screenshot({ path: test.info().outputPath('log-panel.png') })
})

test('what-if: T0 and dates wait for the FEWS time', async ({
  mount,
  page,
}) => {
  const fews = await mockFews(page)
  const component = await mount('services/useNowDefault/FewsTime/WhatIf')
  const timeZero = component.getByRole('group', { name: 'Time zero' })
  await expect(timeZero.getByRole('spinbutton', { name: 'day' })).toHaveValue(
    '',
  )
  await page.waitForTimeout(500)
  expect(fews.requests('forecasttimes')).toHaveLength(0)

  fews.answer()
  await expectDate(timeZero, '2025-11-14T09:31')
  await expect(fromYear(component)).toHaveValue('2025')
  expect(days(fews.requests('forecasttimes')[0], 'timeZero')).toEqual([
    '2025-11-14',
  ])
  await expect(component.getByRole('button', { name: 'Submit' })).toBeEnabled()
  await page.screenshot({ path: test.info().outputPath('what-if.png') })
})

test('what-if: a typed T0 stays when FEWS answers', async ({ mount, page }) => {
  const fews = await mockFews(page)
  const component = await mount('services/useNowDefault/FewsTime/WhatIf')
  const timeZero = component.getByRole('group', { name: 'Time zero' })
  await typeDate(timeZero, '2025-10-01T06:00')
  await leaveDate(timeZero)

  fews.answer()
  await expect(fromYear(component)).toHaveValue('2025')
  await expectDate(timeZero, '2025-10-01T06:00')
})

test('what-if: a T0 is asked once it is typed or chosen', async ({
  mount,
  page,
}) => {
  const fews = await mockFews(page)
  const component = await mount('services/useNowDefault/FewsTime/WhatIf')
  const timeZero = component.getByRole('group', { name: 'Time zero' })
  fews.answer()
  await expectDate(timeZero, '2025-11-14T09:31')
  const asked = () => fews.requests('forecasttimes').length
  await expect.poll(asked).toBeGreaterThan(0)
  const before = asked()

  await typeDate(timeZero, '2025-10-21T06:15')
  await page.waitForTimeout(800)
  expect(asked()).toBe(before)
  await page.keyboard.press('Enter')
  await expect.poll(asked).toBe(before + 1)

  await component
    .locator('.datetime-field')
    .getByRole('button', { name: 'Open calendar' })
    .click()
  await page.getByRole('gridcell', { name: /23/ }).first().click()
  await expectDate(timeZero, '2025-10-23T06:15')
  await expect.poll(asked).toBe(before + 2)
})

test('what-if: a T0 of the calendar has no seconds', async ({
  mount,
  page,
}) => {
  const fews = await mockFews(page, { now: '2025-11-14T08:31:27Z' })
  const component = await mount('services/useNowDefault/FewsTime/WhatIf')
  fews.answer()
  const field = component.locator('.datetime-field')
  await expectDate(field, '2025-11-14T09:31')
  await field.getByRole('button', { name: 'Open calendar' }).click()
  await page.getByRole('gridcell', { name: /23/ }).first().click()
  await expect
    .poll(() =>
      fews.requests('forecasttimes').at(-1)?.searchParams.get('timeZero'),
    )
    .toBe('2025-11-23T08:31:00Z')
})

test('what-if: the clock of the computer when FEWS fails', async ({
  mount,
  page,
}) => {
  const fews = await mockFews(page)
  const component = await mount('services/useNowDefault/FewsTime/WhatIf')
  const timeZero = component.getByRole('group', { name: 'Time zero' })

  fews.answer(500)
  const year = await page.evaluate(() => String(new Date().getFullYear()))
  await expectDate(timeZero, year)
})

test('data analysis: a live update is around the FEWS time', async ({
  mount,
  page,
}) => {
  const fews = await mockFews(page)
  const component = await mount('services/useNowDefault/FewsTime/Analysis')
  await page.waitForTimeout(800)
  expect(fews.requests('timeseries')).toHaveLength(0)

  fews.answer()
  await expect(
    component.getByRole('button', { name: /12.*16 Nov 2025/ }),
  ).toBeVisible()
  await expect.poll(() => fews.requests('timeseries').length).toBe(1)
  expect(days(fews.requests('timeseries')[0], 'startTime', 'endTime')).toEqual([
    '2025-11-12',
    '2025-11-16',
  ])
  await page.screenshot({ path: test.info().outputPath('analysis.png') })
})
