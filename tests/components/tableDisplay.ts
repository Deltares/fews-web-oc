import { expect, type Locator, type Page } from '@playwright/test'

// The table of a display, filled with what a web service answers: the story
// `FromDisplay` and the answers of the service for its four series. For the
// tests that go the way a display goes, from the answers to the cells.

const hour = 3_600_000

function cellAt(component: Locator, time: number, series: string) {
  return component
    .locator(`tbody tr[data-row-id="${new Date(time).toISOString()}"]`)
    .locator(`td[data-column-id="${series}"]`)
}

const story = 'table/TimeSeriesTableDisplay/FromDisplay'
const start = Date.UTC(2025, 2, 1)
const rowCount = 30
export const at = (index: number) => start + index * hour
/** The time of FEWS: twenty minutes after the forecast starts */
const now = at(15) + 20 * 60_000
const missing = '-999.0'

function piDate(time: number) {
  const [date, rest] = new Date(time).toISOString().split('T')
  return { date, time: rest.slice(0, 8) }
}

type PiEvent = {
  value: string
  flag: string
  comment?: string
  user?: string
}
/** The events the web service has for a series, by row; none for undefined */
const events: Record<string, (index: number) => PiEvent | undefined> = {
  // A hindcast: FEWS fills the times after its last value. Five unreliable
  // values, a comment and a value a user changed.
  'level-north': (index) => {
    if (index >= 15) return { value: missing, flag: '8' }
    if (index === 3) return { value: '2.31', flag: '0', comment: 'Checked' }
    if (index === 4) return { value: '2.30', flag: '1', user: 'forecaster' }
    return {
      value: (2 + index / 100).toFixed(2),
      flag: index >= 5 && index <= 9 ? '6' : '0',
    }
  },
  // A forecast: only its values
  'level-south': (index) =>
    index >= 15
      ? { value: (3 + index / 100).toFixed(2), flag: '0' }
      : undefined,
  // Hourly: two times without a value, and two times without an event
  rainfall: (index) => {
    if (index === 10 || index === 11) return { value: missing, flag: '9' }
    if (index === 20 || index === 21) return undefined
    return { value: (index / 10).toFixed(1), flag: '0' }
  },
  // Every three hours; the event of row 12 is not there
  index: (index) =>
    index % 3 === 0 && index !== 12
      ? { value: String(40 + index), flag: '0' }
      : undefined,
}
const steps: Record<string, string> = { index: '3' }

function timeSeriesAnswer(key: string) {
  const seriesEvents = []
  for (let index = 0; index < rowCount; index++) {
    const event = events[key](index)
    if (event) seriesEvents.push({ ...piDate(at(index)), ...event })
  }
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
          timeStep: { unit: 'hour', multiplier: steps[key] ?? '1' },
          startDate: piDate(at(0)),
          endDate: piDate(at(rowCount - 1)),
          missVal: missing,
          stationName: key,
          units: 'm',
        },
        events: seriesEvents,
      },
    ],
  }
}

const flags = [
  { flag: '0', source: 'ORIGINAL', quality: 'RELIABLE', name: 'Original' },
  { flag: '1', source: 'CORRECTED', quality: 'RELIABLE', name: 'Corrected' },
  {
    flag: '6',
    source: 'ORIGINAL',
    quality: 'UNRELIABLE',
    name: 'Unreliable',
  },
  {
    flag: '8',
    source: 'COMPLETED',
    quality: 'UNRELIABLE',
    name: 'Completed unreliable',
  },
  { flag: '9', source: 'ORIGINAL', quality: 'UNRELIABLE', name: 'Missing' },
]

/**
 * How the web service answers for a series, when not with its events.
 * `plain` is a value for every hour, without a flag or a comment.
 */
type Answer = 'fails' | 'no events' | 'plain' | Promise<unknown>

function plainAnswer(key: string) {
  const json = timeSeriesAnswer(key)
  json.timeSeries[0].header.timeStep = { unit: 'hour', multiplier: '1' }
  json.timeSeries[0].events = Array.from({ length: rowCount }, (_, index) => ({
    ...piDate(at(index)),
    value: (1 + index / 100).toFixed(2),
    flag: '0',
  }))
  return json
}

export const displayStory = story

export async function answerRequests(
  page: Page,
  answers: Record<string, Answer> = {},
) {
  await page.route('**/test-fews/**', async (route) => {
    const url = new URL(route.request().url())
    const key = url.searchParams.get('series')
    const answer = key ? answers[key] : undefined
    if (answer === 'fails') return route.fulfill({ status: 500, body: '' })
    if (answer === 'plain' && key) {
      return route.fulfill({ json: plainAnswer(key) })
    }
    if (answer !== undefined) {
      // Not before the test lets it go
      if (answer !== 'no events') await answer
      const json = timeSeriesAnswer('level-north')
      json.timeSeries[0].events = []
      return route.fulfill({ json })
    }
    if (url.pathname.endsWith('/systemtime')) {
      return route.fulfill({ body: new Date(now).toISOString() })
    }
    if (url.pathname.endsWith('/flags'))
      return route.fulfill({ json: { flags } })
    if (!url.pathname.endsWith('/timeseries') || !key) {
      return route.fulfill({ json: {} })
    }
    return route.fulfill({ json: timeSeriesAnswer(key) })
  })
}

export async function mountDisplay(
  mount: (story: string, props?: object) => Promise<Locator>,
  page: Page,
  answers: Record<string, Answer> = {},
  props?: object,
) {
  await answerRequests(page, answers)
  const component = await mount(story, props)
  await expect(cellAt(component, at(14), 'level-north')).toHaveText('2.14')
  // The flags of FEWS have arrived: the unreliable values have their line
  await expect(
    cellAt(component, at(9), 'level-north').locator('.table-cell__run'),
  ).toHaveCount(1)
  return component
}
