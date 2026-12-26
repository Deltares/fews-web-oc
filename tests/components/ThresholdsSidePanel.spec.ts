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

async function showThisNode(aside: Locator) {
  await aside.getByRole('button', { name: 'This node' }).click()
}
const toggle = (aside: Locator, name: 'This node' | 'All nodes') =>
  aside.getByRole('button', { name })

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
    /Extraordinary state of defence\s*·\s*1/,
    /severity 2\s*·\s*1/,
    /Watch\s*·\s*2/,
    /No precipitation\s*·\s*300/,
  ])

  // A lower level still finds the location that also crosses a higher one
  await chips.getByRole('button', { name: /Watch/ }).click()
  await expect(rows).toHaveCount(3)
  await expect(aside).toContainText('below a higher one')

  expect(await analyze(page)).toEqual([])
})

test('the count of a level is not read as part of its name', async ({
  mount,
  page,
}) => {
  await mount(story('NumberedLevels'))
  const aside = await open(page)
  await page.locator('#main-side-panel').evaluate((element) => {
    element.style.width = '380px'
  })
  const chips = aside.getByRole('group', { name: 'Severity levels' })
  const buttons = chips.getByRole('button')
  // Highest severity first
  await expect(buttons).toHaveText([
    /4\s*·\s*12/,
    /3\s*·\s*0/,
    /2\s*·\s*1/,
    /1\s*·\s*6/,
  ])
  // The unit is drawn after each count
  const units = () =>
    buttons.evaluateAll((elements) =>
      elements.map(
        (element) =>
          getComputedStyle(element.querySelector('.level-count')!, '::after')
            .content,
      ),
    )
  expect(await units()).toEqual(Array(4).fill('" loc."'))
  await expect(buttons.nth(0)).toHaveAccessibleName('Level: 4, 12 locations')
  await expect(buttons.nth(1)).toHaveAccessibleName('Level: 3, 0 locations')
  await expect(buttons.nth(2)).toHaveAccessibleName('Level: 2, 1 location')

  const boxes = () =>
    buttons.evaluateAll((elements) =>
      elements.map((element) => {
        const { top, height } = element.getBoundingClientRect()
        return { top, height }
      }),
    )
  // Four short names fit on one line
  const before = await boxes()
  expect(new Set(before.map((box) => box.top)).size).toBe(1)

  // Pressed shows a check mark, and keeps the height
  await buttons.nth(0).click()
  await expect(buttons.nth(0)).toHaveAttribute('aria-pressed', 'true')
  await expect(buttons.nth(0).locator('[data-name="ui-icon"]')).toBeVisible()
  const after = await boxes()
  expect(new Set(after.map((box) => box.height))).toEqual(
    new Set(before.map((box) => box.height)),
  )
  expect(await analyze(page)).toEqual([])
})

test('levels with long names wrap on a phone', async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await mount(story('Crossings'))
  const aside = await open(page)
  await showThisNode(aside)
  const chips = aside.getByRole('group', { name: 'Severity levels' })
  await expect(
    chips.getByRole('button', { name: 'Level: No precipitation, 300' }),
  ).toContainText('300')
  const fits = await chips.evaluate(
    (group) => group.scrollWidth <= group.clientWidth,
  )
  expect(fits).toBe(true)
})

test('loading and a failed request show no number', async ({ mount, page }) => {
  await mount(story('Loading'))
  await expect(mark(page)).toHaveAttribute('data-mark', '…')
  let aside = await open(page)
  await showThisNode(aside)
  await expect(aside).toContainText('Loading thresholds')
  await expect(aside).not.toContainText('no crossings')

  await mount(story('Failed'))
  await expect(mark(page)).toHaveAttribute('data-mark', '?')
  aside = panel(page)
  if (!(await aside.isVisible())) aside = await open(page)
  await showThisNode(aside)
  await expect(aside).toContainText('Thresholds not available')
  await expect(aside).not.toContainText('no crossings')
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
    'FEWS reports no crossings for "Quiet reach"',
  )
  const aside = await open(page)
  await expect(aside).toContainText(
    'FEWS reports no crossings for "Quiet reach"',
  )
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
  await toggle(aside, 'All nodes').click()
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

test('a node FEWS does not answer for is not counted as zero', async ({
  mount,
  page,
}) => {
  await mount(story('UnknownNode'))
  await expect(mark(page)).toHaveAttribute('data-mark', '–')
  const aside = await open(page)
  await expect(aside).toContainText('Thresholds not available')
  await expect(aside).not.toContainText('no crossings')
  await expect(aside).not.toContainText('0 locations')
})

test('crossings below a node with locations of its own are shown', async ({
  mount,
  page,
}) => {
  await mount(story('Parent'))
  const aside = await open(page)
  await expect(aside).toContainText('FEWS reports no crossings for "Branch"')
  await expect(aside.getByRole('treeitem', { name: /Twig/ })).toContainText(
    '4 locations with crossings',
  )
  await expect(aside).not.toContainText('0 locations')
})

test('crossings below are shown too when FEWS sends levels of the node', async ({
  mount,
  page,
}) => {
  await mount(story('ParentWithLevels'))
  const aside = await open(page)
  await expect(aside).toContainText('FEWS reports no crossings for "Trunk"')
  await expect(aside.getByRole('treeitem', { name: /Shoot/ })).toContainText(
    '2 locations with crossings',
  )
  await expect(aside).not.toContainText('0 locations with')
})

test('says when the crossings below are out of date', async ({
  mount,
  page,
}) => {
  await mount(story('Parent'))
  const aside = await open(page)
  await expect(aside.getByRole('treeitem', { name: /Twig/ })).toBeVisible()
  await expect(aside).not.toContainText('Not updated since')
  await page.getByRole('button', { name: 'Refresh fails' }).click()
  // The node itself, and the nodes below
  await expect(aside.getByText('Not updated since')).toHaveCount(2)
  await expect(aside.getByRole('treeitem', { name: /Twig/ })).toBeVisible()
})

test('without a node nothing is loading', async ({ mount, page }) => {
  await mount(story('NoNode'))
  await expect(mark(page)).toHaveAttribute('data-mark', '–')
  await expect(button(page)).toHaveAccessibleDescription('No node selected')
  const aside = await open(page)
  await showThisNode(aside)
  await expect(aside).toContainText('No node selected')
  await expect(aside).not.toContainText('Loading')
})

test('a count of nodes that are not in the menu is said', async ({
  mount,
  page,
}) => {
  await mount(story('CountOnly'))
  const aside = await open(page)
  await showThisNode(aside)
  await expect(aside).toContainText(
    'FEWS counts 23 locations with crossings for this node',
  )
  await expect(aside).toContainText('not in this menu')
})

test('a node with crossings of its own opens on this node', async ({
  mount,
  page,
}) => {
  await mount(story('Crossings'))
  const aside = await open(page)
  await expect(toggle(aside, 'This node')).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  // The choice of the user stays on another node
  await toggle(aside, 'All nodes').click()
  await page.getByRole('button', { name: 'Other node' }).click()
  await expect(toggle(aside, 'All nodes')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('a node without own levels opens on all nodes', async ({
  mount,
  page,
}) => {
  await mount(story('CountOnly'))
  const aside = await open(page)
  await expect(toggle(aside, 'All nodes')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('the name of the location keeps its room', async ({ mount, page }) => {
  await mount(story('Crossings'))
  const aside = await open(page)
  const name = aside.getByTitle('A gauging station with a long name')
  for (const [width, room] of [
    [400, 160],
    [316, 110],
  ]) {
    await page.locator('#main-side-panel').evaluate((element, value) => {
      element.style.width = `${value}px`
    }, width)
    await expect
      .poll(() => name.evaluate((element) => element.clientWidth))
      .toBeGreaterThan(room)
  }
})

test('Escape in another panel leaves it open', async ({ mount, page }) => {
  await mount(story('Crossings'))
  await button(page).focus()
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeFocused()

  await page.getByRole('button', { name: 'Share' }).click()
  const share = page.getByRole('complementary', { name: 'Share' })
  await expect(share).toBeVisible()
  await share.focus()
  await page.keyboard.press('Escape')
  await expect(share).toBeVisible()
  await expect(button(page)).not.toBeFocused()
})

test('"Try again" stays busy and keeps the focus', async ({ mount, page }) => {
  await mount(story('Failed'))
  const aside = await open(page)
  const retry = aside.getByRole('button', { name: 'Try again' })

  await page.getByRole('button', { name: 'Service hangs' }).click()
  await retry.focus()
  await page.keyboard.press('Enter')
  await expect(retry).toHaveAttribute('aria-busy', 'true')
  await expect(retry).toBeFocused()
  await expect(aside).toContainText('Thresholds not available')
  await expect(mark(page)).toHaveAttribute('data-mark', '?')
})

test('after a successful "Try again" the focus stays in the panel', async ({
  mount,
  page,
}) => {
  await mount(story('Failed'))
  const aside = await open(page)
  await page.getByRole('button', { name: 'Service works' }).click()
  await aside.getByRole('button', { name: 'Try again' }).focus()
  await page.keyboard.press('Enter')
  await expect(aside.getByRole('button', { name: /max/ })).toHaveCount(4)
  await expect(aside).toBeFocused()
})
