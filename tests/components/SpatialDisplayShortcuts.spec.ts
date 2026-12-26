import { test, expect, type Page } from '@playwright/test'

const story = 'wms/panel/SpatialDisplayShortcuts/Default'

const aggregationSelect = (page: Page) =>
  page.getByRole('combobox', { name: 'Accumulation' })
const memberTrigger = (page: Page) =>
  page.getByRole('button', { name: /^member \S/i })
const memberGrid = (page: Page) => page.getByRole('group', { name: 'Member' })

test('E opens the ensemble members and the arrow keys select one', async ({
  mount,
  page,
}) => {
  await mount(story)
  const selection = page.locator('[data-test-id="selection"]')
  await page.getByRole('button', { name: 'Focus target' }).focus()

  await page.keyboard.press('e')
  const active = memberGrid(page).getByRole('button', { pressed: true })
  await expect(active).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(selection).toHaveText('1h #1')
  // The grid has 10 columns
  await page.keyboard.press('ArrowDown')
  await expect(selection).toHaveText('1h #11')
  await expect(active).toBeFocused()
})

test('A focuses the aggregations and the arrow keys select one', async ({
  mount,
  page,
}) => {
  await mount(story)
  const selection = page.locator('[data-test-id="selection"]')
  await page.getByRole('button', { name: 'Focus target' }).focus()

  await page.keyboard.press('a')
  await expect(aggregationSelect(page)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(selection).toHaveText('3h #0')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(selection).toHaveText('1h #0')

  // The other shortcut still works from the select
  await page.keyboard.press('e')
  await expect(memberGrid(page)).toBeVisible()
})

test('Escape closes the member grid, then leaves its button', async ({
  mount,
  page,
}) => {
  await mount(story)
  await page.getByRole('button', { name: 'Focus target' }).focus()
  await page.keyboard.press('e')
  await expect(memberGrid(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(memberGrid(page)).toBeHidden()
  await expect(memberTrigger(page)).toBeFocused()
  await expect
    .poll(async () => {
      await page.keyboard.press('Escape')
      return memberTrigger(page).evaluate(
        (trigger) => trigger === document.activeElement,
      )
    })
    .toBe(false)
})

test('Escape leaves the aggregation select', async ({ mount, page }) => {
  await mount(story)
  await page.getByRole('button', { name: 'Focus target' }).focus()
  await page.keyboard.press('a')
  // The first Escape goes to the open tooltip (WCAG 1.4.13)
  await expect(page.getByRole('tooltip')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(aggregationSelect(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(aggregationSelect(page)).not.toBeFocused()
})

test('opening and selecting keep the height of the toolbar', async ({
  mount,
  page,
}) => {
  await mount(story)
  const chip = page.locator('.control-chip--container')
  const height = async () => (await chip.boundingBox())!.height
  // Compact controls are 32px, with a border around the chip
  expect(await height()).toBeLessThanOrEqual(34)

  await aggregationSelect(page).click()
  await expect(page.getByRole('option')).toHaveCount(3)
  expect(await height()).toBeLessThanOrEqual(34)
  await page.getByRole('option', { name: '6h' }).click()

  await memberTrigger(page).click()
  await expect(memberGrid(page)).toBeVisible()
  expect(await height()).toBeLessThanOrEqual(34)
  await memberGrid(page).getByRole('button', { name: '12' }).click()
  await expect(page.locator('[data-test-id="selection"]')).toHaveText('6h #12')
  // Stays open, to compare members
  await expect(memberGrid(page)).toBeVisible()
})

test('the mouse wheel steps through the members', async ({ mount, page }) => {
  await mount(story)
  const selection = page.locator('[data-test-id="selection"]')
  await memberTrigger(page).hover()
  await page.mouse.wheel(0, 100)
  await expect(selection).toHaveText('1h #1')
  await page.mouse.wheel(0, -100)
  await expect(selection).toHaveText('1h #0')
})

test('A and E do nothing while single key shortcuts are off', async ({
  mount,
  page,
}) => {
  await mount(story, { singleKeyShortcuts: false })
  const target = page.getByRole('button', { name: 'Focus target' })
  await target.focus()
  await page.keyboard.press('e')
  await page.keyboard.press('a')
  await expect(target).toBeFocused()
})

test('Tab visits each map selector once and returns to the selected member', async ({
  mount,
  page,
}) => {
  await mount(story)
  await page.getByRole('button', { name: 'Focus target' }).focus()
  await page.keyboard.press('Tab')
  await expect(aggregationSelect(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(memberTrigger(page)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(
    memberGrid(page).getByRole('button', { name: '1', exact: true }),
  ).toBeFocused()
})

test('ui-sdk can select both aggregation and member by name', async ({
  mount,
  page,
}) => {
  await mount(story)
  const act = (ref: string, action: string, args: string[] = []) =>
    page.evaluate(
      async (step) => {
        const { spatialAgent } = window as Window &
          typeof globalThis & {
            spatialAgent: ReturnType<
              typeof import('@ui-sdk/vue/agent').createAgent
            >
          }
        const result = await spatialAgent.act({ steps: [step] })
        return result.ok
      },
      { ref, action, args },
    )
  expect(await act('Accumulation', 'setValue', ['6h'])).toBe(true)
  await memberTrigger(page).click()
  await expect(memberGrid(page)).toBeVisible()
  expect(await act('12', 'press')).toBe(true)
  await expect(page.locator('[data-test-id="selection"]')).toHaveText('6h #12')
})

test('named members fit the layer panel and remain selectable', async ({
  mount,
  page,
}) => {
  await mount('wms/panel/SpatialDisplayShortcuts/NamedMembers')
  const row = page.locator('[data-name="information-panel-row"]')
  const ensemble = page.getByRole('combobox', { name: 'Ensemble' })
  const member = page.getByRole('combobox', { name: 'Member' })
  const bounds = await row.boundingBox()
  const first = await ensemble.boundingBox()
  const second = await member.boundingBox()
  expect(first!.x + first!.width).toBeLessThanOrEqual(second!.x)
  expect(second!.x + second!.width).toBeLessThanOrEqual(
    bounds!.x + bounds!.width,
  )
  await member.click()
  await page.getByRole('option', { name: 'High precipitation' }).click()
  await expect(page.locator('output')).toHaveText('High precipitation')
})

test('a narrow touch grid keeps full targets and navigates by visible row', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await mount(story, { density: 'touch' })
  await page.getByRole('button', { name: 'Focus target' }).focus()
  await page.keyboard.press('e')
  const grid = memberGrid(page)
  const buttons = grid.getByRole('button')
  await expect(buttons).toHaveCount(20)
  const cells = await buttons.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().toJSON()),
  )
  expect(
    cells.every(
      (cell) => cell.width >= 44 && cell.height >= 44 && cell.right <= 360,
    ),
  ).toBe(true)
  const nextRow = cells.findIndex((cell) => cell.y > cells[0].y)
  expect(nextRow).toBeGreaterThan(1)
  await page.keyboard.press('ArrowDown')
  await expect(buttons.nth(nextRow)).toBeFocused()
})

test('layer options share a row when space permits and wrap when narrow', async ({
  mount,
  page,
}) => {
  await mount('wms/panel/SpatialDisplayShortcuts/LayerOptions')
  const toggle = page.getByRole('switch')
  const period = page.getByText('3h', { exact: true })
  const input = page.getByRole('textbox', { name: 'Member' })
  const range = page.getByText('Members 0–19', { exact: true })
  const middle = async (control: typeof input) => {
    const box = (await control.boundingBox())!
    return box.y + box.height / 2
  }
  expect(
    Math.abs((await middle(toggle)) - (await middle(period))),
  ).toBeLessThan(3)
  expect(Math.abs((await middle(input)) - (await middle(range)))).toBeLessThan(
    3,
  )
  await toggle.press('Space')
  await expect(period).toBeHidden()
  await toggle.press('Space')
  await page
    .locator('[data-name="information-panel-row"]')
    .first()
    .evaluate((row) => {
      row.parentElement!.style.width = '250px'
    })
  expect(await middle(period)).toBeGreaterThan((await middle(toggle)) + 10)
})
