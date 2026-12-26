import { test, expect, type Page } from '@playwright/test'
import { analyze } from './axe'

const story = 'spatialdisplay/SpatialDisplay/Thresholds'

// The kinds of Bridge (watch), of Mill (no crossing), and of Weir (warning)
// and Lock (no crossing)
const kinds = (page: Page) =>
  page.getByRole('group', { name: 'Kinds of locations' }).getByRole('button')
const weirs = (page: Page) => kinds(page).and(page.getByLabel('weir'))
const row = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(name) })
const offMap = (page: Page) =>
  page.getByRole('listitem').filter({ hasText: 'not on map' })
const chip = (page: Page, level: string) =>
  page
    .getByRole('complementary')
    .getByRole('button', { name: new RegExp(`^Level: ${level}`) })
const overview = (page: Page) => page.getByRole('complementary')
const marker = (page: Page) => page.locator('.maplibregl-marker')

test('a kind switched off stays off when a level is chosen and cleared', async ({
  mount,
  page,
}) => {
  await mount(story)
  await expect(kinds(page)).toHaveCount(3)
  await expect(offMap(page)).toHaveCount(0)

  await weirs(page).click()
  await expect(offMap(page)).toHaveText(/Weir\s*not on map/)

  for (let click = 0; click < 2; click++) {
    await chip(page, 'Warning').click()
    await expect(kinds(page)).toHaveCount(3)
    await expect(weirs(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(offMap(page)).toHaveText(/Weir\s*not on map/)
  }
})

test('a level without locations keeps the control, and search all of them', async ({
  mount,
  page,
}) => {
  await mount(story)
  await expect(overview(page)).toContainText('2 locations')

  await chip(page, 'Extreme').click()

  await expect(overview(page)).toContainText('0 of 2 locations')
  await expect(kinds(page)).toHaveCount(3)
  await expect(page.getByTestId('search')).toHaveText(
    'Bridge, Weir, Lock, Mill',
  )
})

test('a level of severity 0 says what the map shows instead of rows', async ({
  mount,
  page,
}) => {
  await mount(story)
  await chip(page, 'No precipitation').click()

  await expect(overview(page)).toContainText(
    'The map shows the locations without a crossing. FEWS does not list them here.',
  )
  // Not "0 of 2": the level counts no crossing
  await expect(overview(page)).toContainText('2 locations')
  await expect(overview(page)).not.toContainText('of 2 locations')

  await chip(page, 'Watch').click()
  await expect(overview(page)).not.toContainText('without a crossing')
  await expect(overview(page)).toContainText('1 of 2 locations')
})

test('the selected location is on the map with the locations switched off', async ({
  mount,
  page,
}) => {
  await mount(story)
  await page.getByRole('button', { name: 'Show locations' }).click()
  await expect(offMap(page)).toHaveCount(2)

  await row(page, 'Weir').click()

  await expect(marker(page)).toHaveCount(1)
  await expect(offMap(page)).toHaveText(/Bridge\s*not on map/)
})

test('a new crossing of a kind that is switched off is reported', async ({
  mount,
  page,
}) => {
  await mount(story)
  await weirs(page).click()

  await page.getByRole('button', { name: 'New crossing' }).click()

  // Lock is a weir too
  await expect(overview(page)).toContainText('3 locations')
  await expect(offMap(page)).toHaveText([/Weir/, /Lock/])
  await expect(
    page.getByRole('button', { name: '2 crossings hidden' }),
  ).toBeVisible()
})

test('every kind switched off shows no location', async ({ mount, page }) => {
  await mount(story)
  await expect(kinds(page)).toHaveCount(3)
  for (const kind of await kinds(page).all()) await kind.click()

  await expect(offMap(page)).toHaveCount(2)
})

test('a new crossing is shown while the control is away', async ({
  mount,
  page,
}) => {
  await mount(story)
  await expect(kinds(page)).toHaveCount(3)
  await page.getByRole('button', { name: 'Draw a box' }).click()
  await expect(kinds(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'New extreme crossing' }).click()

  await expect(overview(page)).toContainText('3 locations')
  await expect(offMap(page)).toHaveCount(0)
})

test('a node without the control hides no kind, and keeps the choice', async ({
  mount,
  page,
}) => {
  await mount(story)
  await weirs(page).click()
  await expect(offMap(page)).toHaveText(/Weir\s*not on map/)
  const toggle = page.getByRole('button', { name: 'Toggle the control' })

  await toggle.click()
  await expect(kinds(page)).toHaveCount(0)
  await expect(offMap(page)).toHaveCount(0)

  await toggle.click()
  await expect(weirs(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(offMap(page)).toHaveText(/Weir\s*not on map/)
})

test('the mark is readable on a narrow dark screen', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mount(story, { theme: 'dark' })
  // On a phone the kinds are behind the button of the locations
  await page
    .getByRole('button', { name: 'Kinds and selected locations' })
    .click()
  await page
    .getByRole('list', { name: 'Locations legend' })
    .getByRole('button', { name: 'Weirs' })
    .click()
  await page.keyboard.press('Escape')

  await expect(offMap(page).getByText('not on map')).toBeInViewport()
  expect(await analyze(page)).toEqual([])
})
