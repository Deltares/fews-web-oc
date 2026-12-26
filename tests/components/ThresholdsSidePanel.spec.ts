import { test, expect, type Locator, type Page } from '@playwright/test'
import { analyze } from './axe'

const story = (name: string) => `sidepanel/ThresholdsSidePanel/${name}`

const button = (page: Page) =>
  page.getByRole('button', { name: 'Thresholds overview' })
/** The number or sign drawn on the button */
const mark = (page: Page) => button(page).locator('[data-mark]')
const panel = (page: Page) =>
  page.getByRole('complementary', { name: 'Thresholds overview' })

async function open(page: Page) {
  await button(page).click()
  await expect(panel(page)).toBeVisible()
  return panel(page)
}

/** The start page of the story is its first node, which shows all nodes */
async function showThisNode(aside: Locator) {
  await aside.getByRole('button', { name: 'This node' }).click()
}

test('a row names its level and says whether the peak is ahead or passed', async ({
  mount,
  page,
}) => {
  await mount(story('Crossings'))
  await expect(button(page)).toHaveAccessibleDescription(
    '4 locations with crossings',
  )
  const aside = await open(page)
  await showThisNode(aside)

  const rows = aside.getByRole('button', { name: /max/ })
  // Worst level first; within a level peaks ahead before passed ones
  await expect(rows).toHaveText([
    /Extraordinary state of defence\s*Lock.*max\s*491\.54\s?m.*in 8 d/,
    /severity 2.*A gauging station.*171\.29.*\+1 parameter.*in 6 d/,
    /Watch\s*Weir.*4\.53.*in 5 h/,
    /Watch\s*Bridge.*4\.9.*1 h ago/,
  ])
  await expect(aside).toContainText('Upper reach · 4 locations · checked')

  // A location counts at its highest level, so the levels add up to the total
  const chips = aside.getByRole('group', { name: 'Severity levels' })
  await expect(chips.getByRole('button')).toHaveText([
    /Extraordinary state of defence\s*1/,
    /severity 2\s*1/,
    /Watch\s*2/,
    /No precipitation\s*300/,
  ])

  // A lower level still finds the location that also crosses a higher one
  await chips.getByRole('button', { name: /Watch/ }).click()
  await expect(rows).toHaveCount(3)
  await expect(aside).toContainText('below a higher one')

  expect(await analyze(page)).toEqual([])
})

test('loading and a failed request show no number', async ({ mount, page }) => {
  await mount(story('Loading'))
  await expect(mark(page)).toHaveAttribute('data-mark', '…')
  let aside = await open(page)
  await showThisNode(aside)
  await expect(aside).toContainText('Loading thresholds')
  await expect(aside).not.toContainText('No level crossed')

  await mount(story('Failed'))
  await expect(mark(page)).toHaveAttribute('data-mark', '?')
  aside = panel(page)
  if (!(await aside.isVisible())) aside = await open(page)
  await showThisNode(aside)
  await expect(aside).toContainText('Thresholds not available')
  await expect(aside).not.toContainText('No level crossed')
  await expect(aside.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('a failed refresh keeps the rows and says since when', async ({
  mount,
  page,
}) => {
  await mount(story('Crossings'))
  const aside = await open(page)
  await showThisNode(aside)
  await page.getByRole('button', { name: 'Refresh fails' }).click()

  await expect(aside).toContainText('Not updated since')
  await expect(aside.getByRole('button', { name: /max/ })).toHaveCount(4)
  await expect(mark(page)).toHaveAttribute('data-mark', '4 ?')

  await page.getByRole('button', { name: 'Refresh works' }).click()
  await expect(aside).not.toContainText('Not updated since')
})

test('a node without crossings says so, with the time', async ({
  mount,
  page,
}) => {
  await mount(story('Nothing'))
  await expect(mark(page)).toHaveAttribute('data-mark', '0')
  await expect(button(page)).toHaveAccessibleDescription(
    'No level crossed in "Quiet reach"',
  )
  const aside = await open(page)
  await expect(aside).toContainText('No level crossed in "Quiet reach"')
  await expect(aside).toContainText('0 locations · checked')
})

test('a node without own levels links to the nodes below, never "0"', async ({
  mount,
  page,
}) => {
  await mount(story('NodesBelow'))
  await expect(mark(page)).toHaveAttribute('data-mark', '–')
  const aside = await open(page)
  await showThisNode(aside)
  await expect(aside).toContainText('No thresholds for this node itself')
  await aside.getByRole('treeitem', { name: /Upper reach/ }).click()
  await expect(page.getByTestId('navigated')).toHaveText(
    'TopologyDisplay {"nodeId":"upper"}',
  )
})

test('all nodes: folded counts, no total and no dead links', async ({
  mount,
  page,
}) => {
  await mount(story('Crossings'))
  const aside = await open(page)
  // The first node of the menu is the start page
  const rivers = aside.getByRole('treeitem', { name: /Rivers/ })
  await expect(rivers).toHaveAttribute('aria-expanded', 'false')
  await expect(aside).toContainText('No total')
  await expect(aside).toContainText('1 node with crossings is not in this menu')

  // A node that only holds other nodes unfolds
  await rivers.getByText('Rivers').click()
  await expect(rivers).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('navigated')).toHaveText('')
  const lower = aside.getByRole('treeitem', { name: /Lower reach/ })
  await expect(lower).toContainText('3 locations with crossings')
  await lower.click()
  await expect(page.getByTestId('navigated')).toHaveText(
    'TopologyDisplay {"nodeId":"lower"}',
  )
  expect(await analyze(page)).toEqual([])
})

test('the keyboard goes into the panel and back', async ({ mount, page }) => {
  await mount(story('Crossings'))
  await button(page).focus()
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(button(page)).toBeFocused()
})

test('fits a phone, in the dark theme', async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await mount(story('Crossings'), { theme: 'dark' })
  const aside = await open(page)
  await showThisNode(aside)
  await expect(aside.getByRole('button', { name: /max/ })).toHaveCount(4)
  const overflow = await aside.evaluate((element) =>
    [...element.querySelectorAll('.threshold_field')].some(
      (row) => row.scrollWidth > row.clientWidth + 1,
    ),
  )
  expect(overflow).toBe(false)
  expect(await analyze(page)).toEqual([])
})
