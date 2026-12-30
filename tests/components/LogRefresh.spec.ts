import { expect, test, type Locator, type Page } from '@playwright/test'

const topOf = async (locator: Locator) =>
  Math.round((await locator.boundingBox())!.y)

/** The row of a task run, by the time of its message */
const runOf = (list: Locator, time: string) =>
  list.locator('[data-index]', { hasText: time }).first()

async function refresh(page: Page, total: number) {
  await page.evaluate(() => window.addLogs!())
  // Without moving the focus, as a press on the button would
  await page
    .getByRole('button', { name: 'Refresh' })
    .evaluate((button: HTMLElement) => button.click())
  const day = page.getByRole('navigation', { name: 'Days and messages' })
  await expect(day.locator('[data-mark]').first()).toHaveAccessibleName(
    new RegExp(`${total} messages`),
  )
}

for (const story of ['NewLogs', 'NewLogsSidePanel']) {
  test(`${story}: an open run stays open and at its place`, async ({
    mount,
    page,
  }) => {
    await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = page.locator('[data-name="ui-virtual-list"]')
    const run = runOf(list, '11:57')
    await run.getByRole('button').click()
    await expect(run.getByText('Message 4 of day 1')).toBeVisible()
    const top = await topOf(run)

    for (const total of [11, 14]) {
      await refresh(page, total)
      await expect(run.getByText('Message 4 of day 1')).toBeVisible()
      await expect(list.locator('[aria-expanded="true"]')).toHaveCount(1)
      await expect.poll(() => topOf(run)).toBe(top)
    }

    // Also after it was out of view, where only a row with the focus stays
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
    await expect(list.getByText('Message 4 of day 1')).toHaveCount(0)
    await list.evaluate((el) => (el.scrollTop = 0))
    await expect(run.getByText('Message 4 of day 1')).toBeVisible()
  })

  test(`${story}: the rows stay at their place, but for the top`, async ({
    mount,
    page,
  }) => {
    await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = page.locator('[data-name="ui-virtual-list"]')
    await expect(runOf(list, '12:00')).toBeVisible()
    await refresh(page, 11)
    await expect(runOf(list, '12:03')).toBeInViewport()

    await list.evaluate((el) => (el.scrollTop = 700))
    const row = list.locator('[data-index="14"]')
    await expect(row).toBeInViewport()
    const time = (await row.textContent())!.match(/\d\d:\d\d/)![0]
    const top = await topOf(row)
    await refresh(page, 14)
    await expect.poll(() => topOf(list.locator('[data-index="17"]'))).toBe(top)
    await expect(list.locator('[data-index="17"]')).toContainText(time)
  })
}
