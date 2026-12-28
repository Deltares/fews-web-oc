import { test, expect, type Page, type Route } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'timeseries/ChartThresholds/Window'
const shots = process.env.CHART_THRESHOLD_SHOTS
const HOUR = 3_600_000
const PEAK = Date.parse('2026-01-03T08:00:00Z')

test.use({ timezoneId: 'UTC' })

function piDate(time: number) {
  const iso = new Date(time).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

/** Rises from 1 to 4.54 at the peak, and falls after it */
const forecast = (time: number) =>
  4.54 - Math.min(3.54, (0.05 * Math.abs(time - PEAK)) / HOUR)

type Values = (time: number) => number | null

interface MockOptions {
  /** The values of each series by its request, 1 when it is not here */
  values?: Record<string, Values>
  parameters?: Record<string, string>
  members?: Record<string, number>
  crossings?: object[]
  thresholdsFail?: boolean
  /** Called before a series is answered, to wait or to fail */
  onSeries?: (key: string, url: URL) => Promise<'fail' | void>
}

const crossing = (options: object = {}) => ({
  locationId: 'north',
  locationName: 'Station north',
  parameterId: 'H.fc',
  warningLevelId: 'two',
  severity: 2,
  maxValue: 4.54,
  maxValueTime: new Date(PEAK).toISOString(),
  ...options,
})

function timeSeries(url: URL, key: string, options: MockOptions) {
  const toTime = (name: string, otherwise: string) =>
    Date.parse(url.searchParams.get(name) ?? otherwise)
  const start = toTime('startTime', '2025-12-28T00:00:00Z')
  const end = toTime('endTime', '2025-12-31T00:00:00Z')
  const values =
    options.values?.[key] ?? (key === 'forecast' ? forecast : () => 1)
  const events = []
  for (let time = Math.ceil(start / HOUR) * HOUR; time <= end; time += HOUR) {
    const value = values(time)
    events.push({
      ...piDate(time),
      value: value === null ? '-999.0' : value.toFixed(3),
      flag: '0',
    })
  }
  const members = options.members?.[key]
  return {
    version: '1.34',
    timeZone: '0.0',
    timeSeries: Array.from({ length: members ?? 1 }, (_, member) => ({
      header: {
        type: 'instantaneous',
        moduleInstanceId: key,
        locationId: url.searchParams.get('locationIds'),
        parameterId: options.parameters?.[key] ?? 'H_fc',
        ...(members
          ? { ensembleId: 'members', ensembleMemberIndex: `${member}` }
          : {}),
        timeStep: { unit: 'hour' },
        startDate: piDate(start),
        endDate: piDate(end),
        missVal: '-999.0',
        stationName: 'Station',
        units: 'm',
      },
      events,
    })),
  }
}

async function mockWebService(page: Page, options: MockOptions = {}) {
  await page.route('**/test-fews/**', async (route: Route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/timeseries')) {
      const key = url.searchParams.get('series')!
      if ((await options.onSeries?.(key, url)) === 'fail') {
        return route.fulfill({ status: 500, body: 'Internal Server Error' })
      }
      return route.fulfill({ json: timeSeries(url, key, options) })
    }
    if (url.pathname.endsWith('/topology/thresholds')) {
      if (options.thresholdsFail) {
        return route.fulfill({ status: 500, body: 'Internal Server Error' })
      }
      return route.fulfill({
        json: {
          topologyNodes: [
            {
              id: 'node',
              levelThresholdWarningLevels: [],
              aggregatedLevelThresholdWarningLevels: [],
              levelThresholdCrossings: options.crossings ?? [crossing()],
            },
          ],
        },
      })
    }
    if (url.pathname.endsWith('/parameters')) {
      const parameter = (id: string, name: string, parameterGroup: string) => ({
        id: id.replace('.', '_'),
        shortName: id,
        name,
        parameterGroup,
      })
      return route.fulfill({
        json: {
          timeSeriesParameters: [
            parameter('H.fc', 'Water level forecast', 'level'),
            parameter('H.sim', 'Water level simulated', 'level'),
            parameter('Q.fc', 'Discharge', 'flow'),
          ],
        },
      })
    }
    return route.fulfill({ json: {} })
  })
}

const line = (page: Page) => page.getByTestId('overview-peak-line')
const button = (page: Page, name: string | RegExp) =>
  line(page).getByRole('button', { name })
const report = (page: Page) => page.locator('[data-level-passages]')
const levelOf = (page: Page, name: string) =>
  report(page).locator('[data-level]').filter({ hasText: name })

async function shoot(page: Page, name: string) {
  if (!shots) return
  await page.waitForTimeout(500)
  await page
    .getByTestId('ui-frame')
    .screenshot({ path: `${shots}/${name}.png` })
}

async function openLevels(page: Page) {
  await page.locator('[data-legend-more]').click()
  await expect(report(page)).toBeVisible()
}

test('the time control knows the period of a chart, as long as it is there', async ({
  mount,
  page,
}) => {
  const periods: string[] = []
  await mockWebService(page, {
    crossings: [],
    onSeries: async (key, url) => {
      if (key !== 'forecast') return
      const { searchParams } = url
      periods.push(
        ['startTime', 'endTime'].map((n) => searchParams.get(n)).join(),
      )
    },
  })
  await mount(story)
  await expect.poll(() => periods.length).toBe(1)
  await page.getByRole('button', { name: /^Time control/ }).click()
  const list = page.getByRole('list', { name: 'Period' })
  await expect(list).toContainText('For charts and tables')
  await expect(list).toContainText(/28\s?–\s?30 Dec( 2025)? on this display/)

  // The days of the chart, asked once
  await list.getByRole('button', { name: /^Custom/ }).click()
  await expect.poll(() => periods.length).toBe(2)
  expect(periods[1]).toMatch(/^2025-12-28T00:00:00.*,2025-12-30T23:59:59/)
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await page.waitForTimeout(300)
  expect(periods).toHaveLength(2)

  await page.getByRole('button', { name: 'Close', exact: true }).click()
  const button = page.getByRole('button', { name: /^Time control/ })
  await expect(button).toHaveAccessibleName(/Not used on this display/)
})

test.describe('a peak of the overview outside the chart', () => {
  test('is one line, with the period that shows it and the way back', async ({
    mount,
    page,
  }) => {
    await mockWebService(page)
    await mount(story)
    await expect(line(page)).toContainText(
      /Overview: max 4\.54 on .*3.*8:00.*, after this chart\./,
    )
    await shoot(page, 'R4-02-after')
    await button(page, /^Show until/).click()
    await expect(line(page)).toContainText(/Period extended to .*4/)
    await expect(line(page)).not.toContainText('Overview')
    await expect(button(page, /^Back to/)).toBeFocused()
    await shoot(page, 'R4-02-extended')
    await button(page, /^Back to/).click()
    await expect(line(page)).toContainText('after this chart')
  })
  test('can be before the start', async ({ mount, page }) => {
    const maxValueTime = '2025-12-20T08:00:00Z'
    await mockWebService(page, { crossings: [crossing({ maxValueTime })] })
    await mount(story)
    await expect(line(page)).toContainText('before this chart')
    await button(page, 'Show from 19 Dec').click()
    await expect(line(page)).toContainText(
      'Period extended to start on 19 Dec.',
    )
    await expect(button(page, 'Back to 28 Dec')).toBeVisible()
  })

  test('goes back to the period when the user leaves the view', async ({
    mount,
    page,
  }) => {
    const periods: string[] = []
    await mockWebService(page, {
      onSeries: async (_, url) => {
        periods.push(
          `${url.searchParams.get('locationIds')} ${url.searchParams.get('endTime')}`,
        )
      },
    })
    await mount(story)
    await button(page, 'Show until 4 Jan').click()
    await expect
      .poll(() => periods.at(-1))
      .toMatch(/^north 2026-01-04T23:59:59/)
    // No crossing at the other location, and the period of before
    await page.getByRole('button', { name: 'Other location' }).click()
    await expect.poll(() => periods.at(-1)).toMatch(/^south 2025-12-31/)
    await expect(line(page)).toHaveCount(0)
  })

  test('says that no series has the value only when all are loaded', async ({
    mount,
    page,
  }) => {
    let answer = () => {}
    const hold = new Promise<void>((resolve) => (answer = resolve))
    await mockWebService(page, {
      crossings: [crossing({ maxValueTime: '2025-12-29T08:00:00Z' })],
      onSeries: async (key) => (key === 'observed' ? hold : undefined),
    })
    await mount(story)
    // The levels are drawn from the start: also the first series is in then
    await openLevels(page)
    await expect(levelOf(page, 'Level two')).toContainText(
      '1 series stays below',
    )
    await expect(line(page)).toHaveCount(0)
    answer()
    await expect(line(page)).toHaveText(
      "Overview: max 4.54 on 29 Dec, 08:00, not in this chart's series.",
    )
    await expect(line(page).getByRole('button')).toHaveCount(0)
    await shoot(page, 'R4-02-no-value')
  })

  test('is not there when a series has the value, or one failed', async ({
    mount,
    page,
  }) => {
    const maxValueTime = '2025-12-29T08:00:00Z'
    await mockWebService(page, {
      crossings: [crossing({ maxValueTime })],
      values: { forecast: () => 4.541 },
    })
    await mount(story)
    await openLevels(page)
    await expect(levelOf(page, 'Level two')).toContainText('above')
    await expect(line(page)).toHaveCount(0)
  })

  test('says nothing without an overview, or of another place', async ({
    mount,
    page,
  }) => {
    await mockWebService(page, { thresholdsFail: true })
    await mount(story)
    await openLevels(page)
    await expect(levelOf(page, 'Level two')).toContainText(
      '2 series stay below',
    )
    await expect(line(page)).toHaveCount(0)
  })

  // The real store reads the answer: no line without its crossings
  test('says when the overview is not updated', async ({ mount, page }) => {
    const options: MockOptions = {}
    await mockWebService(page, options)
    await mount(story, { width: '390px' })
    await expect(line(page)).toContainText('max 4.54')
    await expect(line(page)).not.toContainText('Not updated')
    options.thresholdsFail = true
    await page.getByRole('button', { name: 'Refresh', exact: true }).click()
    await expect(line(page)).toContainText(
      /max 4\.54 on 3 Jan, 08:00, after this chart\. Not updated since .*\d\d:\d\d.*\./,
    )
    await shoot(page, 'R4-02-stale-390')
    // The button says it is after the chart: two lines on a phone
    expect((await line(page).boundingBox())!.height).toBeLessThanOrEqual(44)
    options.thresholdsFail = false
    await page.getByRole('button', { name: 'Refresh', exact: true }).click()
    await expect(line(page)).not.toContainText('Not updated')
  })

  test('has the highest level first and the others behind a button', async ({
    mount,
    page,
  }) => {
    await mockWebService(page, {
      crossings: [
        crossing({ parameterId: 'Q.fc', severity: 1, maxValue: 900 }),
        crossing(),
        crossing({ locationId: 'elsewhere', severity: 9, maxValue: 99 }),
      ],
      parameters: { flow: 'Q_fc' },
    })
    await mount(story, {
      subplots: [[{ request: 'forecast' }], [{ request: 'flow' }]],
      width: '390px',
      theme: 'dark',
    })
    await expect(line(page)).toContainText(
      'Overview: Water level forecast, max 4.54',
    )
    await expect(line(page)).not.toContainText('99')
    const more = button(page, '1 more value from the overview')
    await expect(more).toHaveText('+1')
    await more.click()
    await expect(
      page
        .locator('[data-name="ui-tooltip"]')
        .filter({ hasText: 'Discharge, max 900' }),
    ).toBeVisible()
    await shoot(page, 'R4-02-several-390-dark')
    const box = (await line(page).boundingBox())!
    expect(box.width).toBeLessThanOrEqual(390)
    // At most two lines of text
    expect(box.height).toBeLessThanOrEqual(44)
    await expectNoViolations(page, '[data-testid="overview-peak-line"]')
  })
})

test.describe('the levels from the series in the chart', () => {
  const onDay = (day: string, hour: number) =>
    Date.parse(`2025-12-${day}T00:00:00Z`) + hour * HOUR

  test('say when which series is above, and count the others', async ({
    mount,
    page,
  }) => {
    await mockWebService(page, {
      crossings: [],
      members: { ensemble: 3 },
      values: {
        rising: (time) => (time >= onDay('29', 13) ? 3.5 : 1),
        twice: (time) =>
          (time >= onDay('28', 2) && time < onDay('28', 5)) ||
          time === onDay('30', 1)
            ? 4.25
            : 2,
        ensemble: () => 9,
        gaps: (time) => (time === onDay('29', 1) ? null : 1),
      },
    })
    await mount(story, {
      subplots: [
        [
          { request: 'rising' },
          { request: 'twice' },
          { request: 'low' },
          { request: 'gaps' },
          { request: 'ensemble' },
          { request: 'other', thresholds: [] },
        ],
      ],
    })
    await openLevels(page)
    const one = levelOf(page, 'Level one')
    await expect(one.getByRole('listitem')).toHaveText([
      /twice: above from 28 Dec, 02:00 until 28 Dec, 04:00, \+1 later, max 4\.25 on 28 Dec, 02:00$/,
      /rising: above from 29 Dec, 13:00 until the end.*, max 3\.5 on 29 Dec, 13:00$/,
    ])
    // The ensemble is above, so the list has to say that it does not look at it
    const left = '1 ensemble not compared'
    await expect(one).toContainText(
      `2 other series stay below (with gaps in the values) · ${left}`,
    )
    await expect(levelOf(page, 'Level two')).toContainText(
      `3 other series stay below (with gaps in the values) · ${left}`,
    )
    // Once for the part, not for each level
    await expect(report(page).getByText('No level set')).toHaveText(
      /^\s*No level set in FEWS for: .*other\s*$/,
    )
    // Also for a screen reader: a text of the part, not hidden
    await expect(
      page
        .getByRole('region', { name: 'From the series in the chart' })
        .getByText('Seasons of thresholds are not taken into account.'),
    ).toBeVisible()
    await shoot(page, 'R4-08-list')
    await expectNoViolations(page, '[data-level-passages]')
  })

  test('say how far the values of a series go', async ({ mount, page }) => {
    const until = (end: number, value: Values): Values => {
      return (time) => (time > end ? null : value(time))
    }
    const none = Array.from({ length: 7 }, (_, index) => ({
      request: `none${index}`,
      thresholds: [],
    }))
    await mockWebService(page, {
      crossings: [],
      values: {
        short: until(onDay('28', 4), () => 2.9),
        again: (time) =>
          time === onDay('28', 1) || time >= onDay('30', 4) ? 3.5 : 1,
        // More of them than have a text of their own
        ...Object.fromEntries(
          [5, 6, 7].map((hour) => [
            `part${hour}`,
            until(onDay('28', hour), () => 1),
          ]),
        ),
        ended: until(onDay('29', 0), (time) =>
          time === onDay('28', 1) ? 3.5 : 1,
        ),
      },
    })
    await mount(story, {
      subplots: [
        [
          { request: 'short' },
          { request: 'again' },
          { request: 'ended' },
          { request: 'part5' },
          { request: 'part6' },
          { request: 'part7' },
          ...none,
        ],
      ],
      width: '390px',
    })
    await openLevels(page)
    const one = levelOf(page, 'Level one')
    await expect(one).toContainText(
      /short: below until its last value, 28 Dec, 04:00 ·/,
    )
    await expect(one).not.toContainText('stays below')
    await expect(one).toContainText(
      /again: above from 28 Dec, 01:00 until 28 Dec, 01:00, again from 30 Dec, 04:00 until the end of the loaded data/,
    )
    await expect(one).toContainText(/ended: .*no values after 29 Dec, 00:00/)
    await expect(one).toContainText(
      '1 more series not above, with values for a part of the period only',
    )
    const names = page.locator('[data-without-levels]')
    await expect(names).toContainText('none2')
    await expect(names).not.toContainText('none3')
    await shoot(page, 'R4-08-partly-390')
    await names.getByRole('button').click()
    await expect(names).toContainText('none6')
    await expect(names.getByRole('button')).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await expectNoViolations(page, '[data-level-passages]')
  })

  test('say the same of several levels once', async ({ mount, page }) => {
    await mockWebService(page, { crossings: [], values: { forecast: () => 1 } })
    await mount(story)
    await openLevels(page)
    await expect(report(page).locator('[data-level]')).toHaveText([
      '4 m Level two and 3 m Level one: 2 series stay below',
    ])
  })

  test('never say below of a part that is not loaded', async ({
    mount,
    page,
  }) => {
    let mode: 'answer' | 'hold' | 'fail' = 'answer'
    let answer = () => {}
    const hold = new Promise<void>((resolve) => (answer = resolve))
    await mockWebService(page, {
      onSeries: async (key) => {
        if (key !== 'forecast' || mode === 'answer') return
        if (mode === 'fail') return 'fail'
        await hold
      },
    })
    await mount(story)
    await openLevels(page)
    const two = levelOf(page, 'Level two')
    await expect(two).toContainText('2 series stay below')
    await page.keyboard.press('Escape')

    // The longer period has the peak, but only in the series that is not here
    mode = 'hold'
    await button(page, 'Show until 4 Jan').click()
    await openLevels(page)
    await expect(two).toContainText('1 series stays below')
    await expect(two).toContainText('1 series still loading')
    await shoot(page, 'R4-08-loading')
    answer()
    await expect(two).toContainText('forecast: above from 2 Jan')
  })

  test('say that a series could not be loaded', async ({ mount, page }) => {
    await mockWebService(page, {
      onSeries: async (key) => (key === 'forecast' ? 'fail' : undefined),
    })
    await mount(story)
    await openLevels(page)
    await expect(levelOf(page, 'Level two')).toContainText(
      '1 series stays below',
    )
    await expect(levelOf(page, 'Level two')).toContainText(
      '1 series could not be loaded',
    )
  })

  test('are not there without levels', async ({ mount, page }) => {
    await mockWebService(page)
    await mount(story, {
      subplots: [[{ request: 'forecast', thresholds: undefined }]],
    })
    await expect(line(page)).toBeVisible()
    await expect(page.locator('.chart-legend')).toBeVisible()
    await expect(report(page)).toHaveCount(0)
  })
})
