import { expect, test } from '@playwright/test'

const story = 'products/ReactiveIframe/LinksWithinPage'

test('a link within the report shows its target, below the toolbar', async ({
  mount,
  page,
}) => {
  const component = await mount(story)
  const report = component.frameLocator('iframe')
  const scroller = component.getByTestId('scroller')
  const popups: unknown[] = []
  page.on('popup', (popup) => popups.push(popup))
  const entries = await page.evaluate(() => history.length)

  for (const [link, target] of [
    ['Levels', 'Levels of today'],
    ['Flows', 'Flows of today'],
    ['High water', 'High water of today'],
    ['Overview', 'Overview of today'],
    ['In the box', 'Text in the box'],
    ['Drawing', 'Levels of today'],
    ['To the top', 'Bulletin'],
    ['Also to the top', 'Bulletin'],
  ]) {
    await report.getByText(link, { exact: true }).click()
    await expect(async () => {
      const view = (await scroller.boundingBox())!
      const box = (await report
        .getByText(target, { exact: true })
        .boundingBox())!
      expect(box.y, link).toBeGreaterThanOrEqual(view.y - 1)
      expect(box.y, link).toBeLessThan(view.y + 60)
    }).toPass({ timeout: 5000 })
  }
  expect(popups).toEqual([])
  // Else Back does nothing for each of them once the report is gone
  expect(await page.evaluate(() => history.length)).toBe(entries)
})

test('an area of a map in the report shows its target', async ({ mount }) => {
  const component = await mount(story)
  const report = component.frameLocator('iframe')
  await report.getByAltText('Map', { exact: true }).click()
  await expect(report.getByText('Levels of today')).toBeInViewport()
})

for (const link of ['Levels in a new tab', 'Other page']) {
  test(`opens a new tab: ${link}`, async ({ mount, page }) => {
    const component = await mount(story)
    const popup = page.waitForEvent('popup')
    await component.frameLocator('iframe').getByText(link).click()
    await (await popup).close()
  })
}
