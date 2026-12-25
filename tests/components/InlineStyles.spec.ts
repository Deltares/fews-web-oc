import { expect, test } from '@playwright/test'

// The gallery has a Content Security Policy without 'unsafe-inline' in
// style-src, like the WebOC should have

const story = 'general/InlineStyles'

test('the policy blocks inline styles', async ({ mount, page }) => {
  await mount('reports/dynamic/DynamicReportInput/Editable')
  const color = await page.evaluate(() => {
    const element = document.createElement('p')
    element.innerHTML = '<b style="color: rgb(1, 2, 3)"></b>'
    document.body.append(element)
    const { color } = getComputedStyle(element.querySelector('b')!)
    element.remove()
    return color
  })
  expect(color).not.toBe('rgb(1, 2, 3)')
})

test('the application itself has no inline styles', async ({ page }) => {
  await page.addInitScript(() => {
    const blocked: string[] = []
    Object.assign(globalThis, { blocked })
    document.addEventListener('securitypolicyviolation', (event) =>
      blocked.push(`${event.effectiveDirective} ${event.sourceFile}`),
    )
  })
  // Outside of the gallery page that the tests reuse
  await page.goto('about:blank')
  await page.goto('/playwright/gallery/index.html')
  await page.evaluate(() =>
    (
      globalThis as unknown as { mount: (story: object) => Promise<void> }
    ).mount({ story: 'branding/Branding/AppBar', props: { brand: true } }),
  )
  await expect(page.getByTestId('app-bar')).toBeVisible()
  expect(await page.evaluate(() => Reflect.get(globalThis, 'blocked'))).toEqual(
    [],
  )
})

test('shows the inline styles of an HTML page', async ({ mount, page }) => {
  await page.route('**/test-inline-styles.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<p style="color: rgb(1, 2, 3); text-align: right">Terms</p>',
    }),
  )
  const component = await mount(`${story}/Html`)
  const text = component.getByText('Terms')
  await expect(text).toHaveCSS('color', 'rgb(1, 2, 3)')
  await expect(text).toHaveCSS('text-align', 'right')
})

test('shows the inline styles of a product in a frame', async ({
  mount,
  page,
}) => {
  await page.route('**/test-fews/**', (route) =>
    route.request().url().includes('bulletin.html')
      ? route.fulfill({
          contentType: 'text/html',
          body: `<style>p { color: rgb(1, 2, 3) }</style>
            <style type="text/x-template">p { color: rgb(9, 9, 9) }</style>
            <p style="text-align: right">Bulletin</p>`,
        })
      : route.fulfill({ json: { permissions: [] } }),
  )
  const component = await mount(`${story}/HtmlProduct`)
  const text = component.frameLocator('iframe').getByText('Bulletin')
  await expect(text).toHaveCSS('color', 'rgb(1, 2, 3)')
  await expect(text).toHaveCSS('text-align', 'right')
})

test('shows the inline styles of a schematic display', async ({
  mount,
  page,
}) => {
  await page.route('**/test-fews/**', (route) => {
    const url = new URL(route.request().url())
    if (!url.searchParams.has('ssd')) {
      return route.fulfill({ json: { permissions: [] } })
    }
    const time = url.searchParams.get('time')
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:fews="http://www.wldelft.nl/fews" width="100" height="100">
        <style>.pump { stroke: rgb(0, 0, ${time}) }</style>
        <rect id="plain" class="pump" width="20" height="20" style="fill: rgb(1, 2, 3)"/>
        <rect id="click" fews:click="true" fews:id="a" y="30" width="20" height="20" style="fill: rgb(4, 5, 6)"/>
      </svg>`,
    })
  })
  const component = await mount(`${story}/Ssd`)
  const plain = component.locator('#plain')
  await expect(plain).toHaveCSS('fill', 'rgb(1, 2, 3)')
  await expect(plain).toHaveCSS('stroke', 'rgb(0, 0, 1)')
  // The component sets the cursor of what can be clicked
  const click = component.locator('#click')
  await expect(click).toHaveCSS('fill', 'rgb(4, 5, 6)')
  await expect(click).toHaveCSS('cursor', 'pointer')
  await expect(component.locator('schematic-status-display')).toHaveCSS(
    'display',
    'flex',
  )

  // A new SVG replaces the style sheet of the previous one
  const count = () => page.evaluate(() => document.adoptedStyleSheets.length)
  const before = await count()
  await component.getByRole('button', { name: 'Next time' }).click()
  await expect(plain).toHaveCSS('stroke', 'rgb(0, 0, 2)')
  expect(await count()).toBe(before)
})

test('the product editor shows and saves inline styles', async ({
  mount,
  page,
}) => {
  const component = await mount(`${story}/ProductEditor`)
  const paragraph = component.locator('.tiptap p')
  await expect(paragraph).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await expect(paragraph).toHaveCSS('text-align', 'right')
  await expect(paragraph.getByText('reader')).toHaveCSS('color', 'rgb(4, 5, 6)')
  await expect(paragraph.getByText('!')).toHaveCSS('font-size', '30px')
  // Tiptap needs this, or it loses spaces
  await expect(component.locator('.tiptap')).toHaveCSS(
    'white-space',
    'break-spaces',
  )

  await paragraph.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' Bye')
  await component.getByRole('button', { name: 'Save' }).click()
  const saved = component.getByTestId('saved')
  await expect(saved).toContainText('Bye')
  await expect(saved).toContainText('<style>.warning')
  await expect(saved).toContainText('text-align: right')
  await expect(saved).toContainText('color: rgb(4, 5, 6)')
  await expect(saved).toContainText('font-size: 30px')
  await expect(saved).toContainText(/<(strong|em)><(strong|em)>important/)
})

test('the report editor keeps the inline styles of an image', async ({
  mount,
}) => {
  const component = await mount(`${story}/ReportImage`)
  const image = component.getByAltText('chart')
  await expect(image).toHaveCSS('border-top-color', 'rgb(1, 2, 3)')
  // The size of the node wins over that in its style, as Tiptap does
  await expect(image).toHaveCSS('width', '40px')
  await component.getByRole('button', { name: 'Change style' }).click()
  await expect(image).toHaveCSS('opacity', '0.5')
})
