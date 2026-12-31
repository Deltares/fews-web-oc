import { expect, test } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = (name: string) => `views/ProductReportView/${name}`

test('shows the newest report, and scrolls to its end', async ({ mount }) => {
  const component = await mount(story('Default'))
  const report = component.frameLocator('iframe')
  await expect(report.getByRole('heading')).toHaveText(
    'Bulletin of 24 December',
  )
  await expect(component.getByRole('button', { name: /24 Dec/ })).toBeVisible()

  const end = report.getByText('End of the bulletin')
  await end.scrollIntoViewIfNeeded()
  await expect(end).toBeInViewport()
  // Below the toolbar and within the page
  const view = (await component.getByTestId('ui-frame').boundingBox())!
  const box = (await end.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height)
})

test('shows another report that is chosen in the menu', async ({
  mount,
  page,
}) => {
  const component = await mount(story('Default'))
  await component.getByRole('button', { name: /24 Dec/ }).click()
  await page.getByRole('menuitem', { name: /23 Dec/ }).click()
  await expect(
    component.frameLocator('iframe').getByRole('heading'),
  ).toHaveText('Bulletin of 23 December')
  await expect(component.getByRole('button', { name: /23 Dec/ })).toBeVisible()
})

test('opens and closes the editor', async ({ mount, page }) => {
  const component = await mount(story('Default'))
  await component.getByRole('button', { name: 'Edit' }).click()
  await expect(component.locator('.tiptap')).toContainText(
    'Bulletin of 24 December',
  )
  await component.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Leave' }).click()
  await expect(component.locator('iframe')).toBeVisible()
})

test('is read-only while saving, and can be closed', async ({
  mount,
  page,
}) => {
  const component = await mount(story('NeverSaves'))
  await component.getByRole('button', { name: 'Edit' }).click()
  const editor = component.locator('.tiptap')
  await editor.getByRole('heading').click()
  await page.keyboard.type('Changed ')
  await expect(component.locator('[inert]')).toHaveCount(0)
  await component.getByRole('button', { name: 'Save' }).click()

  await expect(editor).toHaveAttribute('contenteditable', 'false')
  await expect(component.locator('[inert]')).toBeVisible()
  const text = await editor.textContent()
  await editor.getByRole('heading').click()
  await page.keyboard.type('Lost ')
  expect(await editor.textContent()).toBe(text)
  // The menu cannot be used either
  const undo = component.locator('[inert] button').first()
  await undo.focus()
  await expect(undo).not.toBeFocused()

  await component.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Leave' }).click()
  await expect(component.locator('iframe')).toBeVisible()
})

test('shows an image as an image', async ({ mount }) => {
  const component = await mount(story('Image'))
  await expect(component.getByRole('img', { name: 'Bulletin' })).toBeVisible()
  await expect(component.locator('iframe')).toHaveCount(0)
})

test('says that there is no report', async ({ mount }) => {
  const component = await mount(story('Empty'))
  await expect(component.getByRole('status')).toContainText(
    'No report available',
  )
})

for (const [name, message] of [
  ['ListFailed', 'The list of reports could not be loaded.'],
  ['ReportFailed', 'This report could not be loaded.'],
]) {
  test(`${name}: shows an error, and tries again`, async ({ mount }) => {
    const component = await mount(story(name))
    await expect(component.getByRole('alert')).toContainText(message)
    await component.getByRole('button', { name: 'Try again' }).click()
    await expect(component.locator('iframe')).toBeVisible()
    await expect(component.getByRole('alert')).toHaveCount(0)
  })
}

test('scrolls the report with the keyboard', async ({ mount, page }) => {
  const component = await mount(story('Default'))
  const report = component.frameLocator('iframe')
  await expect(report.getByRole('heading')).toBeInViewport()
  await component.getByRole('button', { name: /24 Dec/ }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('PageDown')
  await expect(report.getByRole('heading')).not.toBeInViewport()
})

// Not with a report: axe does not see that its frame takes the focus and
// scrolls, which the test above checks
test('has no axe violations', async ({ mount, page }) => {
  for (const theme of ['light', 'dark'] as const) {
    for (const density of ['compact', 'touch'] as const) {
      for (const name of ['ReportFailed', 'Empty']) {
        await mount(story(name), { theme, density })
        await expectNoViolations(page, '[data-testid="ui-frame"]')
      }
    }
  }
})
