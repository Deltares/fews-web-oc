import { test, expect, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = (name: string) => `general/TimeSliderKeys/${name}`

const time = (page: Page, name = 'map') => page.getByTestId(`${name}-time`)
const slider = (page: Page, name = 'map') => page.getByTestId(name)
const followButton = (page: Page, name = 'map') =>
  slider(page, name).getByRole('button', { name: /^Follow/ })
const focus = (page: Page, name: string) =>
  page.getByRole('button', { name: `Focus ${name}`, exact: true }).focus()

/** Longer than the shortest time between two steps of a held key */
const HELD = 250

test('J and L step, stop at the ends, and stop playing', async ({
  mount,
  page,
}) => {
  await mount(story('Default'))
  await expect(time(page)).toHaveText('14:00')

  // Without any focus
  await page.keyboard.press('l')
  await expect(time(page)).toHaveText('15:00')
  await page.keyboard.press('j')
  await page.keyboard.press('j')
  await expect(time(page)).toHaveText('13:00')
  await page.keyboard.press('j')
  await page.keyboard.press('j')
  await expect(time(page)).toHaveText('12:00')
  for (let i = 0; i < 8; i++) await page.keyboard.press('l')
  await expect(time(page)).toHaveText('18:00')

  // From the buttons and the thumb of the slider as well
  await page.getByRole('slider').focus()
  await page.keyboard.press('j')
  await expect(time(page)).toHaveText('17:00')
  await page.getByRole('button', { name: 'Next time step' }).focus()
  await page.keyboard.press('j')
  await expect(time(page)).toHaveText('16:00')

  await page.keyboard.press('k')
  await expect(
    page.getByRole('button', { name: 'Pause', exact: true }),
  ).toBeVisible()
  await page.keyboard.press('j')
  await expect(
    page.getByRole('button', { name: 'Play', exact: true }),
  ).toBeVisible()
})

test('K plays and pauses, N follows now as the button does', async ({
  mount,
  page,
}) => {
  await mount(story('Default'))
  await page.keyboard.press('k')
  await expect(
    page.getByRole('button', { name: 'Pause', exact: true }),
  ).toBeVisible()
  await expect(time(page)).not.toHaveText('14:00')
  await page.keyboard.press('k')
  await expect(
    page.getByRole('button', { name: 'Play', exact: true }),
  ).toBeVisible()

  await page.keyboard.press('n')
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(time(page)).toHaveText('16:00')
  await page.keyboard.press('n')
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(time(page)).toHaveText('16:00')
})

test('a held J or L repeats the step, K and N do not repeat', async ({
  mount,
  page,
}) => {
  await mount(story('Default'))
  await page.keyboard.down('l')
  await expect(time(page)).toHaveText('15:00')
  await page.waitForTimeout(HELD)
  await page.keyboard.down('l')
  await expect(time(page)).toHaveText('16:00')
  // Sooner than a step of a held key
  await page.keyboard.down('l')
  await page.keyboard.up('l')
  await expect(time(page)).toHaveText('16:00')
  // A press is not held back
  await page.keyboard.press('l')
  await page.keyboard.press('l')
  await expect(time(page)).toHaveText('18:00')

  await page.keyboard.down('n')
  await page.keyboard.down('n')
  await page.keyboard.up('n')
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'true')
})

test('a held key waits while the picture loads, a press does not', async ({
  mount,
  page,
}) => {
  await mount(story('Default'), { isLoading: true })
  await page.keyboard.down('l')
  await expect(time(page)).toHaveText('15:00')
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(HELD)
    await page.keyboard.down('l')
  }
  await page.keyboard.up('l')
  await expect(time(page)).toHaveText('15:00')
  await page.keyboard.press('l')
  await expect(time(page)).toHaveText('16:00')
})

test('the keys leave fields, lists, trees, menus and dialogs alone', async ({
  mount,
  page,
}) => {
  await mount(story('Default'))
  const unchanged = async () => {
    await expect(time(page)).toHaveText('14:00')
    await expect(followButton(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(
      page.getByRole('button', { name: 'Play', exact: true }),
    ).toBeVisible()
  }

  const note = page.getByRole('textbox', { name: 'Note' })
  await note.focus()
  await page.keyboard.type('jklnJKLN')
  await expect(note).toHaveValue('jklnJKLN')
  await unchanged()

  await page.getByRole('combobox', { name: 'Unit' }).focus()
  await page.keyboard.type('jkln')
  await unchanged()

  // Typing searches in them
  const stations = page.getByRole('listbox', { name: 'Stations' })
  await stations.getByRole('option', { name: 'alpha' }).focus()
  await page.keyboard.press('n')
  await expect(stations.getByRole('option', { name: 'north' })).toBeFocused()
  await page.keyboard.press('l')
  await unchanged()

  const areas = page.getByRole('tree', { name: 'Areas' })
  await areas.getByRole('treeitem', { name: 'east' }).focus()
  await page.keyboard.press('n')
  await expect(areas.getByRole('treeitem', { name: 'north' })).toBeFocused()
  await page.keyboard.press('j')
  await unchanged()

  await page.getByRole('button', { name: 'Menu', exact: true }).focus()
  await page.keyboard.press('Enter')
  // Only when the menu has the focus, the keys are its own
  await expect(page.getByRole('menuitem', { name: 'export' })).toBeFocused()
  await page.keyboard.press('n')
  await expect(page.getByRole('menuitem', { name: 'new' })).toBeFocused()
  await page.keyboard.press('l')
  await unchanged()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()

  await page.getByRole('button', { name: 'Open dialog' }).click()
  await expect(page.getByRole('dialog', { name: 'Question' })).toBeVisible()
  await page.keyboard.type('jkln')
  await page.keyboard.press('Escape')
  await unchanged()
})

test('match the letter without modifiers, on any layout', async ({
  mount,
  page,
}) => {
  await mount(story('Default'))
  for (const keys of ['Shift+L', 'Control+l', 'Alt+l', 'Meta+l']) {
    await page.keyboard.press(keys)
  }
  await expect(time(page)).toHaveText('14:00')

  const body = page.locator('body')
  // AltGr, as Windows sends it
  await body.dispatchEvent('keydown', {
    key: 'l',
    code: 'KeyL',
    ctrlKey: true,
    altKey: true,
  })
  // Another letter on the place of L, as Dvorak has it
  await body.dispatchEvent('keydown', { key: 'n', code: 'KeyL' })
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'true')
  await body.dispatchEvent('keydown', { key: 'h', code: 'KeyJ' })
  await expect(time(page)).toHaveText('16:00')
  // The letter L from another place
  await body.dispatchEvent('keydown', { key: 'l', code: 'KeyP' })
  await expect(time(page)).toHaveText('17:00')
  // With Caps Lock
  await body.dispatchEvent('keydown', { key: 'J', code: 'KeyJ' })
  await expect(time(page)).toHaveText('16:00')
})

test('the keys are in the buttons and in the list of shortcuts', async ({
  mount,
  page,
}) => {
  await mount(story('Default'))
  for (const [name, title, key] of [
    ['Previous time step', 'Previous time step (J)', 'J'],
    ['Play', 'Play (K)', 'K'],
    ['Next time step', 'Next time step (L)', 'L'],
  ]) {
    const button = page.getByRole('button', { name, exact: true })
    // The key is between invisible marks that keep its direction
    await expect(async () => {
      const text = await button.getAttribute('title')
      expect(text?.replace(/[\u2066\u2069]/g, '')).toBe(title)
    }).toPass()
    await expect(button).toHaveAttribute('aria-keyshortcuts', key)
  }
  await expect(followButton(page)).toHaveAttribute('aria-keyshortcuts', 'N')
  await followButton(page).hover()
  const tooltip = page.locator('[data-name="ui-tooltip"]:visible')
  await expect(tooltip).toContainText(/\(.N.\)/)
  await page.mouse.move(0, 0)
  await expect(tooltip).toHaveCount(0)

  await expectNoViolations(page, '[data-testid="map"]')

  await page.getByRole('button', { name: 'Show hints' }).click()
  await expect(page.locator('[data-name="shortcut-badge"]')).toHaveCount(4)
  await page.keyboard.press('l')
  await expect(page.locator('[data-name="shortcut-badge"]')).toHaveCount(0)
  await expect(time(page)).toHaveText('15:00')

  await page.keyboard.press('?')
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(
    dialog.getByRole('heading', { name: 'Time slider' }),
  ).toBeVisible()
  await expect(dialog.getByText('Follow now, or stop following')).toBeVisible()
})

test('nothing while single key shortcuts are off', async ({ mount, page }) => {
  await mount(story('Default'), { singleKeyShortcuts: false })
  await page.keyboard.type('lkn')
  await expect(time(page)).toHaveText('14:00')
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'false')
  const next = page.getByRole('button', { name: 'Next time step' })
  await expect(next).toHaveAttribute('title', 'Next time step')
  await expect(next).not.toHaveAttribute('aria-keyshortcuts')
  await page.getByRole('button', { name: 'Show hints' }).click()
  await expect(page.locator('[data-name="shortcut-badge"]')).toHaveCount(0)
})

for (const [name, props] of [
  ['without a slider', { hasSlider: false }],
  ['with a hidden slider', { isSliderHidden: true }],
] as const) {
  test(`${name} they are not in the list`, async ({ mount, page }) => {
    await mount(story('Default'), props)
    await page.keyboard.press('l')
    await page.keyboard.press('?')
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
    await expect(
      dialog.getByRole('heading', { name: 'Anywhere' }),
    ).toBeVisible()
    await expect(
      dialog.getByRole('heading', { name: 'Time slider' }),
    ).toBeHidden()
  })
}

test('in a dashboard they are for the panel with its own slider or the shared one', async ({
  mount,
  page,
}) => {
  await mount(story('Dashboard'))
  await page.keyboard.press('l')
  await expect(time(page, 'shared')).toHaveText('16:00')
  await focus(page, 'chart')
  await page.keyboard.press('l')
  await expect(time(page, 'shared')).toHaveText('17:00')
  await focus(page, 'remote')
  await page.keyboard.press('l')
  await expect(time(page, 'remote')).toHaveText('14:00')
  await expect(time(page, 'shared')).toHaveText('17:00')
})

test('with two displays they are for the one with the focus, else for none', async ({
  mount,
  page,
}) => {
  await mount(story('TwoDisplays'))
  await page.getByRole('button', { name: 'Elsewhere' }).focus()
  await page.keyboard.press('l')
  await expect(time(page, 'first')).toHaveText('14:00')
  await expect(time(page, 'second')).toHaveText('14:00')
  await focus(page, 'second')
  await page.keyboard.press('l')
  await expect(time(page, 'second')).toHaveText('15:00')
  await expect(time(page, 'first')).toHaveText('14:00')
})

test('work while the focus is in a server report', async ({ mount, page }) => {
  const component = await mount(story('Report'))
  const report = component.frameLocator('iframe')
  await report.getByRole('button', { name: 'In the report' }).click()

  await page.keyboard.press('l')
  await expect(time(page)).toHaveText('15:00')
  await page.keyboard.down('l')
  await page.waitForTimeout(HELD)
  await page.keyboard.down('l')
  await page.keyboard.up('l')
  await expect(time(page)).toHaveText('17:00')
  await page.keyboard.press('n')
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByTestId('searches')).toHaveText('1')
  await page.keyboard.press('?')
  await expect(
    page.getByRole('dialog', { name: 'Keyboard shortcuts' }),
  ).toBeVisible()
})

test('leave the typing and the own keys of a report to it', async ({
  mount,
  page,
}) => {
  const component = await mount(story('Report'))
  const report = component.frameLocator('iframe')
  const remark = report.getByRole('textbox', { name: 'Remark' })
  await remark.click()
  await page.keyboard.type('jkln?')
  await expect(remark).toHaveValue('jkln?')

  const editor = report.getByRole('textbox', { name: 'Editor' })
  await editor.click()
  await page.keyboard.type('jkln')
  await expect(editor).toContainText('jkln')

  await report.getByRole('option', { name: 'one' }).focus()
  await page.keyboard.press('l')

  await report.getByRole('button', { name: 'Own keys' }).click()
  await page.keyboard.press('l')
  await expect(report.locator('#heard')).toHaveText('l')

  await expect(time(page)).toHaveText('14:00')
  await expect(
    page.getByRole('dialog', { name: 'Keyboard shortcuts' }),
  ).toBeHidden()
})

test('a report of another origin keeps its keys, without an error', async ({
  mount,
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const component = await mount(story('Report'), { isOtherOrigin: true })
  const button = component
    .frameLocator('iframe')
    .getByRole('button', { name: 'In the report' })
  await button.focus()
  await expect(button).toBeFocused()
  await page.keyboard.press('l')
  await page.waitForTimeout(HELD)
  await expect(time(page)).toHaveText('14:00')
  expect(errors).toEqual([])
})

const item = (page: Page, name: string) =>
  page
    .getByRole('tree', { name: 'Areas' })
    .getByRole('treeitem', { name, exact: true })
const playing = (page: Page) =>
  page.getByRole('button', { name: 'Pause', exact: true })

test('after a click in a tree they are for the time', async ({
  mount,
  page,
}) => {
  await mount(story('Widgets'))
  await item(page, 'east').click()
  await expect(item(page, 'east')).toBeFocused()
  await page.keyboard.press('l')
  await expect(time(page)).toHaveText('15:00')
  await page.keyboard.press('j')
  await expect(time(page)).toHaveText('14:00')

  // Held: also the repeats that are too soon for a step stay with the page
  await page.keyboard.down('l')
  await page.waitForTimeout(HELD)
  await page.keyboard.down('l')
  await page.keyboard.down('l')
  await page.keyboard.up('l')
  await expect(time(page)).toHaveText('16:00')
  await expect(item(page, 'east')).toBeFocused()

  // N follows now, although an item starts with it
  await page.keyboard.press('n')
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(item(page, 'east')).toBeFocused()
})

test('a tree that was reached with the keyboard searches by letters', async ({
  mount,
  page,
}) => {
  await mount(story('Widgets'))
  await page.getByRole('button', { name: 'Start' }).focus()
  await page.keyboard.press('Tab')
  await expect(item(page, 'east')).toBeFocused()
  await page.keyboard.press('l')
  await expect(item(page, 'lake')).toBeFocused()
  await expect(time(page)).toHaveText('14:00')
})

test('after a click and an arrow key a tree searches by letters', async ({
  mount,
  page,
}) => {
  await mount(story('Widgets'))
  await item(page, 'east').click()
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'north')).toBeFocused()
  await page.keyboard.press('l')
  await expect(item(page, 'lake')).toBeFocused()
  await expect(time(page)).toHaveText('14:00')
})

test('after a click on a closed select they are for the time', async ({
  mount,
  page,
}) => {
  await mount(story('Widgets'))
  const select = page.getByRole('combobox', { name: 'Parameter' })
  await select.click()
  // The open list keeps the letters
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.keyboard.press('j')
  await expect(time(page)).toHaveText('14:00')
  await page.getByRole('option', { name: 'flow' }).click()
  await expect(select).toBeFocused()
  await page.keyboard.press('l')
  await expect(time(page)).toHaveText('15:00')
  await expect(select).toHaveText('flow')
})

test('a closed select that was reached with the keyboard takes letters', async ({
  mount,
  page,
}) => {
  await mount(story('Widgets'))
  const select = page.getByRole('combobox', { name: 'Parameter' })
  await select.focus()
  await page.keyboard.press('l')
  await expect(select).toHaveText('level')
  await expect(time(page)).toHaveText('14:00')
})

test('the aggregation select keeps only the letters of its items', async ({
  mount,
  page,
}) => {
  await mount(story('Widgets'))
  const select = page.getByTestId('aggregation').getByRole('combobox')
  await select.focus()
  await page.keyboard.press('k')
  await expect(playing(page)).toBeVisible()
  await page.keyboard.press('k')
  await expect(playing(page)).toBeHidden()
  const before = await time(page).textContent()
  await page.keyboard.press('l')
  await expect(select).toContainText('long')
  await expect(time(page)).toHaveText(before!)

  await select.click()
  await page.getByRole('option', { name: /day/ }).click()
  await expect(select).toBeFocused()
  await page.keyboard.press('j')
  await page.keyboard.press('j')
  await page.keyboard.press('l')
  await expect(select).toContainText('day')
  await expect(time(page)).not.toHaveText(before!)
})

test('work next to the open panel of the ensemble members', async ({
  mount,
  page,
}) => {
  await mount(story('Widgets'))
  await page.getByTestId('ensemble').getByRole('button').click()
  const member = page.getByRole('button', { name: '2', exact: true })
  await member.click()
  await expect(member).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('l')
  await expect(time(page)).toHaveText('15:00')
  await expect(member).toBeVisible()
})

test('nothing in a modal dialog, also after a click in its tree', async ({
  mount,
  page,
}) => {
  await mount(story('Widgets'))
  await page.getByRole('button', { name: 'Tree dialog' }).click()
  const dialog = page.getByRole('dialog', { name: 'Tree dialog' })
  const east = dialog.getByRole('treeitem', { name: 'east' })
  await east.click()
  await page.keyboard.press('l')
  await expect(dialog.getByRole('treeitem', { name: 'lake' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(time(page)).toHaveText('14:00')
})

test('a slider in a dialog shows no keys', async ({ mount, page }) => {
  await mount(story('Widgets'))
  await page.getByRole('button', { name: 'Slider dialog' }).click()
  const next = slider(page, 'shot').getByRole('button', {
    name: 'Next time step',
  })
  await expect(next).toHaveAttribute('title', 'Next time step')
  await expect(next).not.toHaveAttribute('aria-keyshortcuts')
  await expect(followButton(page, 'shot')).not.toHaveAttribute(
    'aria-keyshortcuts',
  )
  await followButton(page, 'shot').hover()
  const tooltip = page.locator('[data-name="ui-tooltip"]:visible')
  await expect(tooltip).toHaveText(/^Follow \w+ time$/)

  await page.getByRole('button', { name: 'Show hints' }).click()
  // The four of the slider behind the dialog, and none of this one
  await expect(page.locator('[data-name="shortcut-badge"]')).toHaveCount(4)
  await next.focus()
  await page.keyboard.press('l')
  await expect(time(page, 'shot')).toHaveText('14:00')
  await expect(time(page)).toHaveText('14:00')
})
