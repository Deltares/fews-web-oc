import { expect, type Page } from '@playwright/test'

export const announcer = (page: Page) =>
  page.locator('[data-ui-sdk-announcer][aria-live="polite"]')

/** Every text the live region has had, as a screen reader says it */
export async function recordAnnouncements(page: Page) {
  await expect(announcer(page)).toBeAttached()
  await page.evaluate(() => {
    const said: string[] = []
    Object.assign(window, { said })
    const region = document.querySelector('[data-ui-sdk-announcer=""]')!
    new MutationObserver(() => {
      if (region.textContent) said.push(region.textContent)
    }).observe(region, { childList: true, characterData: true, subtree: true })
  })
  return () =>
    page.evaluate(() => (window as unknown as { said: string[] }).said)
}
