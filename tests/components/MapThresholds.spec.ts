import { test, expect, type Page } from '@playwright/test'
import { analyze } from './axe'

const story = 'spatialdisplay/SpatialDisplay/Thresholds'

// Every icon has the name of its group, so they are told apart by their order:
// the kinds of Bridge (watch), Weir (warning) and Lock and Mill (no crossing)
const kinds = (page: Page) =>
  page.locator('.locations-map-control__categories button')
const row = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(name) })
const offMap = (page: Page) =>
  page.getByRole('listitem').filter({ hasText: 'not on map' })
const chip = (page: Page, level: string) =>
  page.getByRole('button', { name: new RegExp(`^Level: ${level}`) })
const overview = (page: Page) => page.getByRole('complementary')
const marker = (page: Page) => page.locator('.maplibregl-marker')

test('an icon switched off stays off when a level is chosen and cleared', async ({
  mount,
  page,
}) => {
  await mount(story)
  await expect(kinds(page)).toHaveCount(3)
  await expect(offMap(page)).toHaveCount(0)

  await kinds(page).nth(1).click()
  await expect(offMap(page)).toHaveText(/Weir\s*not on map/)

  for (let click = 0; click < 2; click++) {
    await chip(page, 'Warning').click()
    await expect(kinds(page)).toHaveCount(3)
    await expect(kinds(page).nth(1)).toHaveAttribute('aria-pressed', 'false')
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

test('a new crossing moves its location to the kind that is switched off', async ({
  mount,
  page,
}) => {
  await mount(story)
  // The icon of a warning, which only Weir has at first
  await kinds(page).nth(1).click()

  await page.getByRole('button', { name: 'New crossing' }).click()

  // Lock now has that icon too, so it is switched off with it
  await expect(overview(page)).toContainText('3 locations')
  await expect(offMap(page)).toHaveText([/Weir/, /Lock/])
})

test('every icon switched off shows no location', async ({ mount, page }) => {
  await mount(story)
  await expect(kinds(page)).toHaveCount(3)
  for (const kind of await kinds(page).all()) await kind.click()

  await expect(offMap(page)).toHaveCount(2)
})

test('a new kind of crossing is shown while the control is away', async ({
  mount,
  page,
}) => {
  await mount(story)
  // Remembers the kinds there are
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
  await kinds(page).nth(1).click()
  await expect(offMap(page)).toHaveText(/Weir\s*not on map/)
  const toggle = page.getByRole('button', { name: 'Toggle the control' })

  await toggle.click()
  await expect(kinds(page)).toHaveCount(0)
  await expect(offMap(page)).toHaveCount(0)

  await toggle.click()
  await expect(kinds(page).nth(1)).toHaveAttribute('aria-pressed', 'false')
  await expect(offMap(page)).toHaveText(/Weir\s*not on map/)
})

test('the mark is readable on a narrow dark screen', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mount(story, { theme: 'dark' })
  await kinds(page).nth(1).click()

  await expect(offMap(page).getByText('not on map')).toBeInViewport()
  expect(await analyze(page)).toEqual([])
})
