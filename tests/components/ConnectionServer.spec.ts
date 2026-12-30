/**
 * The mark against a real server: slow answers, a full connection pool and a
 * lost network, as the browser itself sees them.
 */
import { expect, test, type Page } from '@playwright/test'
import { createServer, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expectNoViolations } from './axe'

const story = 'layouts/DefaultLayout/Page'
const FEWS_NOW = '2026-12-29T22:10:00Z'

test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' })

/** A FEWS of another origin, without Timing-Allow-Origin */
function createFews() {
  const fews = {
    url: '',
    /** How the request for the time is treated */
    time: 'answers' as 'answers' | 'waits',
    isGone: false,
    askedTime: 0,
    waitingTime: [] as ServerResponse[],
    waitingImages: [] as ServerResponse[],
    server: undefined as unknown as Server,
    answerTime() {
      fews.time = 'answers'
      for (const response of fews.waitingTime.splice(0)) response.end(FEWS_NOW)
    },
    /** Every request fails from now on, also those that wait */
    drop() {
      fews.isGone = true
      for (const response of [
        ...fews.waitingTime.splice(0),
        ...fews.waitingImages.splice(0),
      ]) {
        response.destroy()
      }
    },
  }
  fews.server = createServer((request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*')
    response.setHeader('Access-Control-Allow-Headers', '*')
    response.setHeader('Cache-Control', 'no-store')
    if (fews.isGone) return request.socket.destroy()
    if (request.method === 'OPTIONS') return response.end()
    const { pathname } = new URL(request.url!, 'http://fews')
    if (pathname.endsWith('/systemtime')) {
      fews.askedTime++
      if (fews.time === 'waits') return fews.waitingTime.push(response)
      return response.end(FEWS_NOW)
    }
    if (pathname.endsWith('/slow')) return fews.waitingImages.push(response)
    response.end('{}')
  })
  return fews
}

let fews: ReturnType<typeof createFews>

test.beforeEach(async ({ page }) => {
  fews = createFews()
  await new Promise<void>((resolve) =>
    fews.server.listen(0, '127.0.0.1', resolve),
  )
  const { port } = fews.server.address() as AddressInfo
  fews.url = `http://127.0.0.1:${port}/fews`
  await page.clock.install({ time: new Date(FEWS_NOW) })
  await page.route('**/test-fews/**', (route) => route.fulfill({ json: {} }))
})

test.afterEach(async () => {
  fews.server.closeAllConnections()
  await new Promise((resolve) => fews.server.close(resolve))
})

const mark = (page: Page) => page.getByTestId('connection-mark')
const clock = (page: Page) => page.getByRole('banner')

/**
 * Lets the time of the app pass in steps, with a moment for the network in
 * between, which does not follow that time
 */
async function pass(page: Page, seconds: number) {
  for (let i = 0; i < seconds; i += 5) {
    await page.clock.runFor(5_000)
    await page.waitForTimeout(50)
    await expect(mark(page)).toHaveCount(0)
  }
}

/** Lets the time of the app pass until the mark is there, or gone */
async function passUntil(page: Page, marks: 0 | 1) {
  await expect
    .poll(
      async () => {
        await page.clock.runFor(5_000)
        return mark(page).count()
      },
      { intervals: [100], timeout: 15_000 },
    )
    .toBe(marks)
}

/** Another request to FEWS, such as of a view */
const ask = (page: Page, url: string) =>
  page.evaluate((url) => fetch(url).then((r) => r.text()), url)

test('takes an answer for the time after 40 s', async ({ mount, page }) => {
  fews.time = 'waits'
  await mount(story, { fews: fews.url })
  await expect.poll(() => fews.waitingTime.length).toBeGreaterThan(0)

  await pass(page, 40)
  fews.answerTime()

  await expect(clock(page)).toContainText('23:1')
  await expect(clock(page)).not.toContainText('--:--')
})

test('has no mark while FEWS answers other requests', async ({
  mount,
  page,
}) => {
  await mount(story, { fews: fews.url })
  await expect(clock(page)).toContainText('23:10')
  fews.time = 'waits'

  for (let i = 0; i < 30; i++) {
    await ask(page, `${fews.url}/other?i=${i}`)
    await pass(page, 10)
  }
  // It was asked, and no answer came
  expect(fews.waitingTime.length).toBeGreaterThan(2)
})

test('waits while slow images hold the connections, until they fail', async ({
  mount,
  page,
}) => {
  await mount(story, { fews: fews.url })
  await expect(clock(page)).toContainText('23:10')
  await page.getByTestId('images').dispatchEvent('click')
  // All the connections of the browser to this server, the others queue
  await expect.poll(() => fews.waitingImages.length).toBe(6)
  const asked = fews.askedTime

  await pass(page, 240)
  // The requests for the time did not get to the server
  expect(fews.askedTime).toBe(asked)

  const said = page.locator('[data-ui-sdk-announcer][aria-live="polite"]')
  fews.drop()
  await passUntil(page, 1)
  // A refused and a lost request cannot be told apart for another origin
  await expect(mark(page)).toHaveAccessibleName(
    /^FEWS cannot be reached since 23:1\d$/,
  )
  await expect(mark(page)).toContainText(/No connection since 23:1\d/)
  // The name says more than the bar shows, which is allowed for hidden text
  await expectNoViolations(page, 'header [data-testid=connection-mark]')
  await page.clock.runFor(1_000)
  await expect(said).toContainText('FEWS cannot be reached since')
  await mark(page).click()
  await expect(page.getByRole('dialog')).toContainText(
    'FEWS cannot be reached since',
  )

  fews.isGone = false
  fews.time = 'answers'
  await passUntil(page, 0)
})

test('goes at the first answer to any request', async ({ mount, page }) => {
  await mount(story, { fews: fews.url })
  await expect(clock(page)).toContainText('23:10')
  fews.drop()
  await passUntil(page, 1)

  // The time is still slow, another request is not
  fews.isGone = false
  fews.time = 'waits'
  await ask(page, `${fews.url}/other`)

  await expect(mark(page)).toHaveCount(0)
})
