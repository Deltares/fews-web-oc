import { test, expect } from '@playwright/test'

const story = 'wms/panel/SpatialDisplayShortcuts/Default'

test('E focuses the ensemble members and the arrow keys select one', async ({
  mount,
  page,
}) => {
  await mount(story)
  const selection = page.locator('[data-test-id="selection"]')
  await page.getByRole('button', { name: 'Focus target' }).focus()

  await page.keyboard.press('e')
  const active = page.locator('button[data-is-active="true"]').nth(1)
  await expect(active).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(selection).toHaveText('1h #1')
  // The grid has 10 columns
  await page.keyboard.press('ArrowDown')
  await expect(selection).toHaveText('1h #11')
})

test('A focuses the aggregations and the arrow keys select one', async ({
  mount,
  page,
}) => {
  await mount(story)
  const selection = page.locator('[data-test-id="selection"]')
  await page.getByRole('button', { name: 'Focus target' }).focus()

  await page.keyboard.press('a')
  await page.keyboard.press('ArrowRight')
  await expect(selection).toHaveText('3h #0')
})

for (const key of ['a', 'e']) {
  test(`Escape closes the hint, then leaves the extension (${key})`, async ({
    mount,
    page,
  }) => {
    await mount(story)
    await page.getByRole('button', { name: 'Focus target' }).focus()
    await page.keyboard.press(key)
    const focusInside = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll('fieldset')).some((fieldset) =>
          fieldset.contains(document.activeElement),
        ),
      )
    expect(await focusInside()).toBe(true)

    // The first Escape goes to the open tooltip (WCAG 1.4.13)
    await page.keyboard.press('Escape')
    expect(await focusInside()).toBe(true)
    await page.keyboard.press('Escape')
    await expect.poll(focusInside).toBe(false)
  })
}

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

test('Tab visits each map selector once and returns to the selected value', async ({
  mount,
  page,
}) => {
  await mount(story)
  await page.getByRole('button', { name: 'Focus target' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowRight')
  const aggregation = page.getByRole('group', { name: 'Accumulation' })
  const member = page.getByRole('group', { name: /Member/ })
  await expect(aggregation.getByRole('button', { pressed: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(member.getByRole('button', { pressed: true })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Shift+Tab')
  await expect(aggregation.getByRole('button', { name: '3h' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    member.getByRole('button', { name: '10', exact: true }),
  ).toBeFocused()
})

test('ui-sdk can select both aggregation and member by name', async ({
  mount,
  page,
}) => {
  await mount(story)
  for (const [key, name] of [
    ['a', '6h'],
    ['e', '12'],
  ]) {
    await page.keyboard.press(key)
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
    const result = await page.evaluate(async (ref) => {
      const { spatialAgent } = window as Window &
        typeof globalThis & {
          spatialAgent: ReturnType<
            typeof import('@ui-sdk/vue/agent').createAgent
          >
        }
      const labels = spatialAgent
        .snapshot()
        .filter((entry) => !entry.offPage)
        .map((entry) => entry.label)
      const action = await spatialAgent.act({
        steps: [{ ref, action: 'press' }],
      })
      return { labels, ok: action.ok }
    }, name)
    expect(result.labels).toContain(name)
    expect(result.labels.every(Boolean)).toBe(true)
    expect(result.ok).toBe(true)
  }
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
  await expect(page.locator('[data-name="ui-select"]').first()).toHaveCSS(
    'min-width',
    /min\(.*100%.*\)/,
  )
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
  const grid = page.getByRole('group', { name: 'Member' })
  const buttons = grid.getByRole('button')
  await expect(buttons).toHaveCount(20)
  await expect
    .poll(async () => (await grid.boundingBox())!.width)
    .toBeLessThan(300)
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
  await page.setViewportSize({ width: 1000, height: 800 })
  await expect
    .poll(async () => (await grid.boundingBox())!.width)
    .toBeGreaterThanOrEqual(440)
  await page.keyboard.press('ArrowDown')
  await expect(buttons.nth(nextRow + 10)).toBeFocused()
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
