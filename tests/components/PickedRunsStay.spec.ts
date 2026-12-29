/** Picked runs in the address: a map with the panel of the runs or Share */
import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/MapState/Default'
const chosen = '/?runs=chosen&mapRun=chosen'
const gone = '/?runs=mc0:7,chosen&mapRun=mc0:7'

interface StoryService {
  requests: { request: string; taskRun: string | null }[]
  runQueries: Record<string, string>[]
  runsFail: boolean
  runsWait: boolean
  isChosenUnlisted: boolean
  currentRunsFail: boolean
  currentRunsWait: boolean
  currentRuns: object[]
  chosenRun?: Record<string, unknown>
  release: () => void
}

const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()
/** Without the mouse, which takes the focus along */
const click = (page: Page, name: string) =>
  page
    .getByRole('button', { name, exact: true })
    .evaluate((button: HTMLElement) => button.click())
const plate = (page: Page) => page.getByTestId('map-run')
const panel = (page: Page) => page.getByTestId('panel')
const address = (page: Page) => page.getByTestId('address')
const shared = (page: Page) => page.getByRole('textbox', { name: 'URL' })
const said = (page: Page) => page.getByTestId('share-runs')

const change = (page: Page, next: Partial<StoryService>) =>
  page.evaluate((next) => {
    const { storyService } = window as unknown as { storyService: StoryService }
    Object.assign(storyService, next)
  }, next)
const read = (page: Page) =>
  page.evaluate(() => {
    const { storyService } = window as unknown as { storyService: StoryService }
    const { requests, runQueries } = storyService
    return JSON.parse(JSON.stringify({ requests, runQueries })) as StoryService
  })
const getLastRun = async (page: Page) =>
  (await read(page)).requests
    .filter(({ request }) => request === 'GetMap')
    .at(-1)?.taskRun

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 900 })
  await page.clock.install({ time: new Date('2026-12-26T10:10:00Z') })
})

const base = { width: 1200, height: 560, runs: 'older' }

test('a link shows the picked run on the map and in the panel', async ({
  mount,
  page,
}) => {
  await mount(story, { ...base, address: chosen, panel: 'runs' })
  await expect(plate(page)).toContainText('Not the current run', {
    useInnerText: true,
  })
  await expect(panel(page).getByText('1 picked', { exact: true })).toBeVisible()
  await expect(
    panel(page).locator('[data-task-run-id="chosen"]').getByRole('checkbox'),
  ).toBeChecked()
  await expect.poll(() => getLastRun(page)).toBe('chosen')
  // At the time of now, as when the run is picked here
  await expect(
    page.getByRole('slider', { name: 'Selected time' }),
  ).toHaveAttribute('aria-valuetext', /10:00/)
  // The map asked for no other run on its way
  const { requests } = await read(page)
  const pictures = requests.filter(({ request }) => request === 'GetMap')
  expect(pictures.every(({ taskRun }) => taskRun === 'chosen')).toBe(true)
  await expectNoViolations(page, '[data-testid="panel"]')

  await panel(page)
    .getByRole('button', { name: /^Clear/ })
    .click()
  await expect(address(page)).toHaveText('/')
  await expect(plate(page)).toBeHidden()
  await expect.poll(() => getLastRun(page)).toBeNull()
})

test('the run stays over charts, and over a layer without a picture', async ({
  mount,
  page,
}) => {
  await mount(story, { ...base, address: chosen, panel: 'runs' })
  await expect(plate(page)).toBeVisible()
  await change(page, {
    chosenRun: {
      id: 'chosen',
      current: false,
      status: 'completed fully successful',
      workflowId: 'rain',
      time0: '2026-12-25T00:00:00Z',
      dispatchTime: '2026-12-25T20:30:00Z',
      topologyAssociations: { layerIds: ['rain', 'fog'] },
    },
  })
  await change(page, { isChosenUnlisted: true })
  await press(page, 'Refresh')
  await press(page, 'Refresh forecasts')
  await expect(
    panel(page).locator('[data-task-run-id="chosen"]'),
  ).toContainText('no data on this display')
  await press(page, 'Charts')
  await expect(plate(page)).toHaveCount(0)
  await press(page, 'Map')
  await expect(plate(page)).toContainText('Not the current run', {
    useInnerText: true,
  })
  await expect.poll(() => getLastRun(page)).toBe('chosen')

  await press(page, 'Layer Snow')
  await expect(plate(page)).toContainText(
    'Shows the current run · Reach model · T0 25 Dec 00:00 has no picture here',
    { useInnerText: true },
  )
  await expect.poll(() => getLastRun(page)).toBeNull()
  await expect(plate(page).locator('.mdi-alert')).toHaveCount(0)
  await expect(address(page)).toHaveText(chosen)
  await expectNoViolations(page, '[data-testid="panel"]')

  await press(page, 'Layer Rain')
  await expect(plate(page)).toContainText('Not the current run', {
    useInnerText: true,
  })
  await expect.poll(() => getLastRun(page)).toBe('chosen')
})

test('names a run that is gone, and removes it', async ({ mount, page }) => {
  await mount(story, { ...base, address: gone, panel: 'runs' })
  await expect(plate(page)).toContainText(
    'Shows the current run · the picked run is no longer in FEWS',
    { useInnerText: true },
  )
  const row = panel(page).locator('[data-task-run-id="mc0:7"]')
  await expect(row).toContainText('Run no longer in FEWS')
  await expect(row).toContainText('mc0:7')
  await expect(panel(page).getByText('2 picked', { exact: true })).toBeVisible()
  const { requests, runQueries } = await read(page)
  expect(requests.map(({ taskRun }) => taskRun)).not.toContain('mc0:7')
  // One request for the two, later ones are not for the run that is gone
  const asked = runQueries.filter((query) => query.taskRunIds)
  expect(asked.filter((query) => query.taskRunIds.includes('mc0:7'))).toEqual([
    expect.objectContaining({ taskRunIds: 'mc0:7,chosen' }),
  ])
  await expectNoViolations(page, '[data-testid="panel"]')

  await row.getByRole('checkbox').click()
  await expect(row).toHaveCount(0)
  await expect(plate(page)).toBeHidden()
  await expect(address(page)).toHaveText('/?runs=chosen')
})

test('a failed request is not a run that is gone', async ({ mount, page }) => {
  const props = { ...base, address: chosen, panel: 'runs', runsAnswer: 'fail' }
  await mount(story, props)
  const row = panel(page).locator('[data-task-run-id="chosen"]')
  await expect(row).toContainText('Run not loaded')
  await expect(plate(page)).toContainText('the picked run is not loaded', {
    useInnerText: true,
  })
  await expect.poll(() => getLastRun(page)).toBeNull()
  // Once more, with the keyboard: the focus and the plate stay
  const again = row.getByRole('button', { name: 'Try again' })
  await change(page, { runsFail: false, runsWait: true })
  await page.keyboard.press('Tab')
  await again.focus()
  await page.keyboard.press('Enter')
  await expect(row.locator('output')).toContainText(/Loading run….*chosen/)
  await expect(again).toBeFocused()
  await expect(plate(page)).toContainText('the picked run is not loaded', {
    useInnerText: true,
  })
  await page.evaluate(() => {
    const { storyService } = window as unknown as { storyService: StoryService }
    storyService.runsWait = false
    storyService.release()
  })
  await expect(row.getByRole('checkbox')).toBeVisible()
  // The row is another one now, and still has the focus
  await expect
    .poll(() =>
      row.evaluate((element) => element.contains(document.activeElement)),
    )
    .toBe(true)
  await expect(plate(page)).toContainText('Not the current run', {
    useInnerText: true,
  })
  await expect(row).not.toContainText('Run not loaded')
  await expect.poll(() => getLastRun(page)).toBe('chosen')
  await expect(address(page)).toHaveText(chosen)
})

test('no picture is asked for while the run is not known', async ({
  mount,
  page,
}) => {
  const props = { ...base, address: chosen, panel: 'runs', runsAnswer: 'wait' }
  await mount(story, props)
  const row = panel(page).locator('[data-task-run-id="chosen"]')
  await expect(row).toContainText('Loading run…')
  await expect(plate(page)).toBeHidden()
  await page.waitForTimeout(300)
  expect(await getLastRun(page)).toBeUndefined()
  await change(page, { runsWait: false })
  await press(page, 'Answer now')
  await expect.poll(() => getLastRun(page)).toBe('chosen')
})

test('Share says what the link does with the runs', async ({ mount, page }) => {
  await mount(story, { ...base, address: chosen, panel: 'share' })
  await expect(said(page)).toHaveText(
    /^The map holds run Reach model, T0 25 Dec, 00:00$/,
  )
  await expect(shared(page)).toHaveValue(/\?runs=chosen&mapRun=chosen$/)
  await expectNoViolations(page, '[data-testid="panel"]')

  await page.getByText('Current run', { exact: true }).click()
  await expect(said(page)).toHaveText('Follows the current run')
  await expect(shared(page)).toHaveValue(/^[^?]+$/)
  // The page itself keeps its picks
  await expect(address(page)).toHaveText(chosen)
})

test('Share holds the run that is the current one now', async ({
  mount,
  page,
}) => {
  await mount(story, {
    width: 1200,
    height: 560,
    layer: 'model',
    address: '/',
    panel: 'share',
  })
  await expect(said(page)).toHaveText('Follows the current run')
  await expect(shared(page)).toHaveValue(/^[^?]+$/)
  await expect.poll(() => getLastRun(page)).toBeNull()
  await page.getByText('Runs shown now').click()
  await expect(said(page)).toHaveText(
    /^The map holds run Reach model, T0 26 Dec, 00:00\s*Does not hold the time$/,
  )
  await expect(shared(page)).toHaveValue(/\?runs=run-00&mapRun=run-00$/)
  await expect(address(page)).toHaveText('/')
})

test('without a link there is nothing to copy, and a retry keeps the focus', async ({
  mount,
  page,
}) => {
  const props = { width: 1200, height: 560, layer: 'model', address: '/' }
  await mount(story, { ...props, panel: 'share' })
  await expect.poll(() => getLastRun(page)).toBeNull()
  await change(page, { currentRunsFail: true })
  await page.getByText('Runs shown now').click()
  await expect(said(page)).toHaveText(
    'The run that is shown could not be loaded',
  )
  await expect(shared(page)).toHaveValue('')
  await expect(
    page.getByRole('button', { name: 'Copy to clipboard' }),
  ).toBeDisabled()

  const again = panel(page).getByRole('button', { name: 'Try again' })
  await again.focus()
  await page.keyboard.press('Enter')
  await expect(said(page)).toHaveText(
    'The run that is shown could not be loaded',
  )
  await expect(again).toBeFocused()
  await change(page, { currentRunsFail: false })
  await page.keyboard.press('Enter')
  await expect(shared(page)).toHaveValue(/\?runs=run-00&mapRun=run-00$/)
  await expect(again).toHaveCount(0)
  await expect(
    panel(page)
      .locator('[tabindex="-1"]')
      .filter({ has: said(page) }),
  ).toBeFocused()
  await expect(
    page.getByRole('button', { name: 'Copy to clipboard' }),
  ).toBeEnabled()
})

const currentRun = (id: string, ...layerIds: string[]) => ({
  id,
  current: true,
  status: 'completed fully successful',
  workflowId: 'rain',
  time0: '2026-12-26T00:00:00Z',
  dispatchTime: '2026-12-25T20:30:00Z',
  topologyAssociations: { layerIds },
})

test('Share holds the run of the layer, the node and the rerun of now', async ({
  mount,
  page,
}) => {
  const props = { width: 1200, height: 560, layer: 'rain', address: '/' }
  await mount(story, { ...props, panel: 'share' })
  await change(page, {
    currentRuns: [currentRun('of-rain', 'rain'), currentRun('of-snow', 'snow')],
  })
  await expect.poll(() => getLastRun(page)).toBeNull()
  await page.getByText('Runs shown now').click()
  await expect(shared(page)).toHaveValue(/\?runs=of-rain&mapRun=of-rain$/)

  // The same T0, and no link until the answer is there
  await change(page, { currentRunsWait: true })
  await press(page, 'Layer Snow')
  await expect(shared(page)).toHaveValue('')
  await expect(said(page)).not.toContainText('The map holds')
  await change(page, { currentRunsWait: false })
  await press(page, 'Answer now')
  await expect(shared(page)).toHaveValue(/\?runs=of-snow&mapRun=of-snow$/)

  // The same layer of another node
  await change(page, { currentRuns: [currentRun('of-far', 'snow')] })
  await press(page, 'Far node')
  await expect(shared(page)).toHaveValue(/\?runs=of-far&mapRun=of-far$/)

  // A rerun with the same T0, found when the picture is renewed
  const copy = page.getByRole('button', { name: 'Copy to clipboard' })
  await copy.focus()
  await change(page, {
    currentRuns: [currentRun('rerun', 'snow')],
    currentRunsWait: true,
  })
  await click(page, 'Refresh')
  await expect(shared(page)).toHaveValue('')
  await expect(copy).toBeFocused()
  await click(page, 'Answer now')
  await expect(shared(page)).toHaveValue(/\?runs=rerun&mapRun=rerun$/)
  await expect(copy).toBeFocused()
})

test('a retry keeps the focus when the map changes meanwhile', async ({
  mount,
  page,
}) => {
  const props = { width: 1200, height: 560, layer: 'model', address: '/' }
  await mount(story, { ...props, panel: 'share' })
  await expect.poll(() => getLastRun(page)).toBeNull()
  await change(page, { currentRunsFail: true })
  await page.getByText('Runs shown now').click()
  const again = panel(page).getByRole('button', { name: 'Try again' })
  await again.focus()
  await change(page, { currentRunsFail: false, currentRunsWait: true })
  await page.keyboard.press('Enter')
  await click(page, 'Layer Rain of the members')
  await expect.poll(() => getLastRun(page)).toBeNull()
  await expect(again).toBeFocused()
  await click(page, 'Answer now')
  await expect(shared(page)).toHaveValue(/\?runs=run-00&mapRun=run-00$/)
  await expect(again).toHaveCount(0)
  await expect(
    panel(page)
      .locator('[tabindex="-1"]')
      .filter({ has: said(page) }),
  ).toBeFocused()
})
