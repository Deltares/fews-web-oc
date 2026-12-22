import { test, expect } from '@playwright/test'

test.describe('display tabs', () => {
  test('are named links, with the current display marked', async ({
    mount,
  }) => {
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

  test('have no background in the framed app bar', async ({ mount }) => {
    const component = await mount('DisplayTabs/Default')
    const tabs = component.getByRole('navigation')
    const transparent = 'rgba(0, 0, 0, 0)'
    await expect(tabs).not.toHaveCSS('background-color', transparent)

    await tabs.evaluate((nav) => {
      nav.parentElement!.classList.add('weboc-app-bar')
      const layout = document.body
      layout.classList.add('weboc-layout')
      layout.dataset.layout = 'framed'
    })
    await expect(tabs).toHaveCSS('background-color', transparent)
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
