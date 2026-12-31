import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'layouts/DefaultLayout/Page'
const phone = { width: 390, height: 800 }
const skipLink = (page: Page) =>
  page.getByRole('link', { name: 'Skip to content' })
const content = (page: Page) => page.getByRole('main')
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const toolbar = (page: Page) =>
  page.getByRole('toolbar', { name: 'Side panels' })
const announcer = (page: Page) =>
  page.locator('[data-ui-sdk-announcer][aria-live="polite"]')
const click = (page: Page, testId: string) =>
  page.getByTestId(testId).dispatchEvent('click')
const nodeLink = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', {
    name,
    exact: true,
  })

/** Every text the live region has had, as a screen reader says it */
async function recordAnnouncements(page: Page) {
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

test.beforeEach(async ({ page }) => {
  await page.route('**/test-fews/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/test-manual.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<h1>How it works</h1><h2>Maps</h2>',
    }),
  )
})

test.describe('skip link', () => {
  for (const [name, viewport] of [
    ['a desktop', { width: 1280, height: 800 }],
    ['a phone', phone],
  ] as const) {
    test(`is the first tab stop on ${name}`, async ({ mount, page }) => {
      await page.setViewportSize(viewport)
      await mount(story)
      await expect(heading(page)).toHaveText('Inland – Map')
      const link = skipLink(page)
      await expect(link).toHaveCSS('clip-path', 'inset(50%)')

      await page.keyboard.press('Tab')
      await expect(link).toBeFocused()
      await expect(link).toHaveCSS('clip-path', 'none')
      await expect(link).toBeInViewport({ ratio: 1 })

      const before = await page.evaluate(() => [location.href, history.length])
      await page.keyboard.press('Enter')
      await expect(content(page)).toBeFocused()
      await expect(link).toHaveCSS('clip-path', 'inset(50%)')
      expect(
        await page.evaluate(() => [location.href, history.length]),
      ).toEqual(before)
      await expect(page.getByTestId('route')).toHaveText(
        '/topology/t/node/inland/map/rain',
      )

      await page.keyboard.press('Tab')
      await expect(page.getByLabel('Map', { exact: true }).last()).toBeFocused()
      // A click in the content does not move the focus to all of it
      await expect(content(page)).not.toHaveAttribute('tabindex')
    })
  }

  test('goes to a dashboard and the frame of a report', async ({
    mount,
    page,
  }) => {
    await mount(story, { start: '/topology/t/node/inland/dashboard' })
    await expect(heading(page)).toHaveText('Inland – Dashboard')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(content(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Enlarge' })).toBeFocused()

    await page.getByRole('link', { name: 'Reports' }).click()
    await expect(heading(page)).toHaveText('Inland – Reports')
    // A report that is still loading gets the focus as a whole, and its link
    // only at the next Tab
    const link = page
      .frameLocator('iframe')
      .getByRole('link', { name: 'Levels' })
    await expect(link).toBeVisible()
    await skipLink(page).focus()
    await page.keyboard.press('Enter')
    await expect(content(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
  })
})

test.describe('title and headings', () => {
  test('follow the node, the view, the location and the language', async ({
    mount,
    page,
  }) => {
    await mount(story, { late: true })
    await expect(page).toHaveTitle('Story')
    await expect(heading(page)).toHaveCount(0)

    await click(page, 'load')
    await expect(page).toHaveTitle('Inland – Map – Story')
    await expect(heading(page)).toHaveText('Inland – Map')

    await click(page, 'location')
    await expect(page).toHaveTitle('Weir, Inland – Map – Story')

    await page.getByRole('link', { name: 'Charts' }).click()
    await expect(page).toHaveTitle('Inland – Charts – Story')
    await click(page, 'german')
    await expect(page).toHaveTitle('Inland – Diagramme – Story')
    await expect(page.getByRole('link', { name: 'Diagramme' })).toBeVisible()
  })

  test('are one of the first level and the parts below it', async ({
    mount,
    page,
  }) => {
    await mount(story, { start: '/topology/t/node/inland/series' })
    await toolbar(page).getByRole('button', { name: 'Run tasks' }).click()
    const second = page.getByRole('heading', { level: 2 })
    await expect(second).toHaveText(['Water levels', 'Run tasks'])
    await expect(heading(page)).toHaveText('Inland – Charts')
    await expect(page.locator('h1')).toHaveCount(1)
  })

  test('take no room, also with a style sheet for headings', async ({
    mount,
    page,
  }) => {
    await mount(story, { start: '/topology/t/node/inland/series' })
    const title = page.getByRole('heading', { name: 'Water levels' })
    const look = () =>
      title.evaluate((element) => {
        const { fontSize, fontWeight, margin, color } =
          getComputedStyle(element)
        return { fontSize, fontWeight, margin, color }
      })
    const parent = await title.evaluate((element) => {
      const { fontSize, fontWeight, color } = getComputedStyle(
        element.parentElement!,
      )
      return { fontSize, fontWeight, margin: '0px', color }
    })
    expect(await look()).toEqual(parent)
    const zoom = page.getByRole('button', { name: 'Zoom' })
    const before = await zoom.boundingBox()
    // Through the CSSOM, which the Content Security Policy allows
    await page.evaluate(() => {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(
        'h1, h2 { font-size: 40px; margin: 30px; color: red; position: static; height: 90px }',
      )
      document.adoptedStyleSheets = [sheet]
    })
    expect(await look()).toEqual(parent)
    expect((await zoom.boundingBox())!.x).toBe(before!.x)
    const h1 = await heading(page).boundingBox()
    expect(h1!.height).toBeLessThanOrEqual(1)
    await page.evaluate(() => (document.adoptedStyleSheets = []))
  })

  test('has one page heading around HTML with a heading', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await click(page, 'manual')
    await expect(
      page.getByRole('heading', { name: 'How it works' }),
    ).toBeVisible()
    // Playwright does not read the aria-level of an h1, the browser does
    const client = await page.context().newCDPSession(page)
    const { nodes } = await client.send('Accessibility.getFullAXTree')
    const headings = nodes
      .filter(({ role }) => role?.value === 'heading')
      .map(({ name, properties }) => [
        properties?.find((property) => property.name === 'level')?.value.value,
        name?.value,
      ])
    expect(headings).toEqual([
      [1, 'Manual'],
      [2, 'How it works'],
      [2, 'Maps'],
    ])
  })
})

test('announces another node or view once, and leaves the focus', async ({
  mount,
  page,
}) => {
  await mount(story, { late: true })
  const said = await recordAnnouncements(page)
  await click(page, 'load')
  await expect(heading(page)).toHaveText('Inland – Map')
  await click(page, 'time')
  await expect(page.getByTestId('route')).toContainText('time=')
  await click(page, 'location')
  await expect(heading(page)).toHaveText('Weir, Inland – Map')

  const charts = page.getByRole('link', { name: 'Charts' })
  await charts.focus()
  await page.keyboard.press('Enter')
  await expect(announcer(page)).toHaveText('Inland – Charts')
  await expect(charts).toBeFocused()

  await nodeLink(page, 'Coastal').click()
  await expect(announcer(page)).toHaveText('Coastal – Charts')
  await expect(nodeLink(page, 'Coastal')).toBeFocused()
  // Nothing was said before: not at the first page, the time or the location
  expect(await said()).toEqual(['Inland – Charts', 'Coastal – Charts'])
})

test.describe('side panel buttons', () => {
  const names = [
    'Thresholds overview',
    'Task overview',
    'Import status',
    'Non-current data',
    'Run tasks',
    'Share',
  ]

  test('are one tab stop in the rail, with arrow keys', async ({
    mount,
    page,
  }) => {
    await mount(story)
    const bar = toolbar(page)
    await expect(bar).toHaveAttribute('aria-orientation', 'vertical')
    const buttons = bar.getByRole('button')
    await expect(buttons).toHaveCount(names.length)
    for (const [index, name] of names.entries()) {
      await expect(buttons.nth(index)).toHaveAccessibleName(name)
      await expect(buttons.nth(index)).toHaveAttribute('title', name)
      await expect(buttons.nth(index)).toHaveAttribute('aria-expanded', 'false')
    }
    await expect(bar.locator('button[tabindex="0"]')).toHaveCount(1)

    await page.getByLabel('Map', { exact: true }).last().focus()
    await page.keyboard.press('Tab')
    await expect(buttons.first()).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(buttons.nth(1)).toBeFocused()
    await page.keyboard.press('End')
    await expect(buttons.last()).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(buttons.nth(names.length - 2)).toBeFocused()

    // Opens the panel, and the button stays the tab stop
    await page.keyboard.press('Enter')
    const run = bar.getByRole('button', { name: 'Run tasks' })
    await expect(run).toHaveAttribute('aria-expanded', 'true')
    await expect(run).toBeFocused()
    await expect(
      page.getByRole('complementary', { name: 'Run tasks' }),
    ).toBeVisible()
    await page.keyboard.press('Home')
    await expect(buttons.first()).toBeFocused()

    // One key leaves the toolbar
    await page.keyboard.press('Tab')
    expect(
      await bar.evaluate((element) => element.contains(document.activeElement)),
    ).toBe(false)
    await expectNoViolations(page, '.side-panel-rail')
  })

  test('are one tab stop in the app bar without a rail', async ({
    mount,
    page,
  }) => {
    await mount(story, { layout: 'classic' })
    const bar = toolbar(page)
    await expect(bar).toHaveAttribute('aria-orientation', 'horizontal')
    // Already in the landmark of the app bar
    await expect(page.getByRole('region', { name: 'Side panels' })).toHaveCount(
      0,
    )
    const buttons = bar.getByRole('button')
    await expect(buttons).toHaveCount(3)
    await buttons.first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(buttons.nth(1)).toBeFocused()
    await page.keyboard.press('End')
    const more = bar.getByRole('button', { name: 'More side panels' })
    await expect(more).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(
      page.getByRole('menuitem', { name: 'Run tasks' }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()
    await expectNoViolations(page, '[role="toolbar"]')
  })

  test('are in the menu of the app bar on a phone', async ({ mount, page }) => {
    await page.setViewportSize(phone)
    await mount(story)
    await expect(toolbar(page)).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: 'Thresholds overview' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'More', exact: true }).focus()
    await page.keyboard.press('Enter')
    await page.getByRole('menuitem', { name: 'Run tasks' }).press('Enter')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Run tasks',
    ])
    await expect(heading(page)).toHaveCount(1)
    await expectNoViolations(page)
  })
})
