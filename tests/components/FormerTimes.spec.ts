import { test, expect } from '@playwright/test'

// In a browser: the order of the popstate listeners is not the same everywhere
test('back and forward do not bring back a time of before now', async ({
  mount,
  page,
}) => {
  const component = await mount(
    'services/useDisplayTime/formerTimes/BrowserHistory',
  )
  const click = (name: string) =>
    component.getByRole('button', { name, exact: true }).click()
  const address = component.getByTestId('address')
  const time = '?time=2026-12-25T05:00:00.000Z'

  await click('Start')
  await click('Go to a')
  await click('Choose a time')
  await expect(address).toHaveText(`/a${time}`)
  await click('Go to b')
  await expect(address).toHaveText(`/b${time}`)
  await page.goBack()
  await expect(address).toHaveText(`/a${time}`)

  await click('Follow now')
  await expect(address).toHaveText('/a')
  await page.goForward()
  await expect(address).toHaveText('/b')
  await page.waitForTimeout(600)
  await expect(address).toHaveText('/b')
  expect(new URL(page.url()).search).toBe('')
})
