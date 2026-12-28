/** The period of the header in the address, with a mocked server */
import { expect, test, type Page } from '@playwright/test'

const story = 'time-control/PeriodInAddress/InAddress'
const now = new Date('2026-12-27T08:31:00Z')
const fixed = '2026-05-03T00:00+02:00/2026-05-23T00:00+02:00'

test.use({ timezoneId: 'Europe/Amsterdam' })

/** `answerTime` answers the first request for the FEWS time */
async function mockFews(page: Page, isTimeLate = false) {
  const asked: URL[] = []
  let answerTime = () => {}
  const isAnswered = isTimeLate
    ? new Promise<void>((resolve) => (answerTime = resolve))
    : Promise.resolve()
  await page.route('**/test-fews/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/systemtime')) {
      await isAnswered
      return route.fulfill({ body: now.toISOString() })
    }
    if (url.pathname.endsWith('/timeseries')) asked.push(url)
    return route.fulfill({ json: { timeSeries: [] } })
  })
  return { asked, answerTime: () => answerTime() }
}

const address = (page: Page) => page.getByTestId('address')
const activator = (page: Page) =>
  page.getByRole('button', { name: /^Time control/ })

test('a chosen period goes to the address, another node and Share', async ({
  mount,
  page,
}) => {
  await mockFews(page)
  await mount(story)
  await expect(address(page)).toHaveText('/display')
  await activator(page).click()
  await page.getByRole('button', { name: /^Last week/ }).click()
  await expect(address(page)).toHaveText('/display?period=-P1W/PT0S')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Other node' }).click()
  await expect(address(page)).toHaveText('/other?period=-P1W/PT0S')
  const shared = page.getByRole('textbox', { name: 'URL' })
  await expect(shared).toHaveValue(/\/embed\/other\?period=-P1W\/PT0S$/)
  await page.getByText('Iframe', { exact: true }).click()
  await expect(shared).toHaveValue(
    /^<iframe src="[^"]+\/embed\/other\?period=-P1W\/PT0S" /,
  )
})

test('back brings the period of that address', async ({ mount, page }) => {
  await mockFews(page)
  await mount(story, { address: '/display?period=-P1W/PT0S' })
  await expect(activator(page)).toContainText('Last week')
  await page.getByRole('button', { name: 'Other node' }).click()
  await expect(address(page)).toHaveText('/other?period=-P1W/PT0S')
  await activator(page).click()
  await page.getByRole('button', { name: /^Next 2 days/ }).click()
  await expect(address(page)).toHaveText('/other?period=PT0S/P2D')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Back' }).click()
  await expect(address(page)).toHaveText('/display?period=-P1W/PT0S')
  await expect(activator(page)).toContainText('Last week')
})

test('a moving period asks data once, after the FEWS time', async ({
  mount,
  page,
}) => {
  const { asked, answerTime } = await mockFews(page, true)
  await mount(story, { address: '/display?period=-P1W/PT0S' })
  await expect(activator(page)).toContainText('Last week')
  await page.waitForTimeout(500)
  expect(asked).toHaveLength(0)

  answerTime()
  await expect.poll(() => asked.length).toBe(1)
  await page.waitForTimeout(500)
  expect(asked).toHaveLength(1)
  const start = Date.parse(asked[0].searchParams.get('startTime')!)
  const week = 7 * 24 * 60 * 60_000
  expect(Math.abs(start - (now.getTime() - week))).toBeLessThan(5 * 60_000)
})

test('a fixed period is asked at once', async ({ mount, page }) => {
  const { asked } = await mockFews(page, true)
  await mount(story, {
    address: `/display?period=${encodeURIComponent(fixed)}`,
  })
  await expect(activator(page)).toContainText(/3\s?–\s?22 May/)
  await expect.poll(() => asked.length).toBe(1)
  expect(asked[0].searchParams.get('startTime')).toBe('2026-05-02T22:00:00Z')
})

test('an unreadable period gives the default and a message', async ({
  mount,
  page,
}) => {
  await mockFews(page)
  await mount(story, { address: '/display?period=<i>week</i>&keep=1' })
  await expect(
    page.getByText('The period in the address cannot be used.'),
  ).toBeVisible()
  await expect(address(page)).toHaveText('/display?keep=1')
  await expect(page.locator('i', { hasText: 'week' })).toHaveCount(0)
})

test('a chart says that it loads while it waits for the FEWS time', async ({
  mount,
  page,
}) => {
  const { asked, answerTime } = await mockFews(page, true)
  await mount(story, { address: '/display?period=-P1W/PT0S', isChart: true })
  const loading = page.getByTestId('period-loading').filter({ visible: true })
  await expect(loading).toHaveText('Loading')
  expect(asked).toHaveLength(0)
  answerTime()
  await expect(loading).toHaveCount(0)
  await expect.poll(() => asked.length).toBeGreaterThan(0)
})
