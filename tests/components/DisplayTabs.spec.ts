import { test, expect } from '@playwright/test'

test.describe('display tabs', () => {
  test('are named links, with the current display marked', async ({
    mount,
    page,
  }) => {
    // Only icons, as on a tablet
    await page.setViewportSize({ width: 900, height: 700 })
    const component = await mount('DisplayTabs/Default')
    const tabs = component.getByRole('navigation', {
      name: 'Node tab selection',
    })
    await expect(tabs.getByRole('link')).toHaveCount(3)
    const map = tabs.getByRole('link', { name: 'Map' })
    const charts = tabs.getByRole('link', { name: 'Charts' })
    await expect(map).toHaveAttribute('title', 'Map')
    await expect(map).toHaveAttribute(
      'href',
      '/topology/warning/node/rainfall/map/rain',
    )
    await expect(map).toHaveAttribute('aria-current', 'page')
    await expect(charts).not.toHaveAttribute('aria-current')

    await charts.click()
    await expect(component.getByTestId('route')).toHaveText(
      '/topology/warning/node/rainfall/series',
    )
    await expect(charts).toHaveAttribute('aria-current', 'page')
    await expect(map).not.toHaveAttribute('aria-current')
  })

  test('show their names on desktop', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 700 })
    const component = await mount('DisplayTabs/Default')
    const map = component.getByRole('link', { name: 'Map' })
    await expect(map).toHaveText('Map')
    await expect(map).not.toHaveAttribute('title')
  })

  test('are a menu of links under the title on phones', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    const component = await mount('DisplayTabs/Default')
    await expect(component.getByRole('navigation')).toHaveCount(0)
    await component.getByRole('button', { name: /^Map/ }).click()
    const map = page.getByRole('menuitem', { name: 'Map' })
    await expect(map).toHaveAttribute('aria-current', 'page')
    await expect(map).toHaveAttribute(
      'href',
      '/topology/warning/node/rainfall/map/rain',
    )
    await page.getByRole('menuitem', { name: 'Charts' }).press('Enter')
    await expect(component.getByTestId('route')).toHaveText(
      '/topology/warning/node/rainfall/series',
    )
  })

  test('follow the link with the keyboard', async ({ mount }) => {
    const component = await mount('DisplayTabs/Default')
    await component.getByRole('link', { name: 'Reports' }).press('Enter')
    await expect(component.getByTestId('route')).toHaveText(
      '/topology/warning/node/rainfall/reports',
    )
  })

  test('leave a click with a modifier to the browser', async ({ mount }) => {
    const component = await mount('DisplayTabs/Default')
    const charts = component.getByRole('link', { name: 'Charts' })
    // The router did not handle it when the default is not prevented
    const prevented = await charts.evaluate((link) => {
      let result: boolean | undefined
      document.addEventListener(
        'click',
        (event) => {
          result = event.defaultPrevented
          event.preventDefault()
        },
        { once: true },
      )
      link.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
        }),
      )
      return result
    })
    expect(prevented).toBe(false)
    await expect(component.getByTestId('route')).toHaveText(
      '/topology/warning/node/rainfall/map/rain',
    )
  })

  test('keep the map tab current with a location selected', async ({
    mount,
  }) => {
    const component = await mount('DisplayTabs/WithLocation')
    await expect(component.getByRole('link', { name: 'Map' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('are hidden for a single display', async ({ mount }) => {
    const component = await mount('DisplayTabs/SingleTab')
    await expect(component.getByTestId('route')).toHaveText(/single/)
    await expect(component.getByRole('navigation')).toHaveCount(0)
  })
})
