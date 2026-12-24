import { test, expect, type Page } from '@playwright/test'

const base = '/topology/side_panel/node'

// An empty report display makes the nodes visible without loading a map.
const nodes = [
  { id: 'configured', name: 'Configured', componentSettingsId: 'run_task' },
  {
    id: 'configured_other',
    name: 'Other',
    componentSettingsId: 'task_overview',
  },
  { id: 'none', name: 'Not configured' },
  { id: 'explicit_none', name: 'Explicit none', componentSettingsId: 'none' },
].map((node) => ({ ...node, reportDisplay: { reports: [] } }))

const showComponentForSettingsId: Record<string, string> = {
  run_task: 'runTask',
  task_overview: 'taskOverview',
  none: 'None',
}

async function mockBackend(page: Page) {
  await page.route(
    '**/fewspiservice/v1/weboc/config?documentFormat=PI_JSON',
    (route) =>
      route.fulfill({
        json: {
          general: {
            title: 'Side panel settings',
            sidePanel: {
              taskOverview: { enabled: true },
              runTask: { enabled: true },
              nonCurrentData: { enabled: true },
            },
          },
          components: [
            {
              id: 'side_panel',
              type: 'TopologyDisplay',
              title: 'Topology',
              showInNavigationMenu: true,
              topologyDisplayNodes: nodes.map((node) => node.id),
            },
          ],
        },
      }),
  )
  await page.route('**/fewspiservice/v1/topology/nodes*', (route) =>
    route.fulfill({ json: { topologyNodes: nodes } }),
  )
  await page.route('**/fewspiservice/v1/topology/thresholds*', (route) =>
    route.abort(),
  )
  await page.route(
    '**/fewspiservice/v1/weboc/config/componentsettings*',
    (route) => {
      const id = new URL(route.request().url()).searchParams.get(
        'componentSettingsId',
      )
      return route.fulfill({
        json: {
          webOCComponentSettings: {
            id,
            sidePanel: { showComponent: showComponentForSettingsId[id ?? ''] },
          },
        },
      })
    },
  )
}

async function openNode(page: Page, name: string) {
  await page
    .locator('[data-test-id="topology-tree"]')
    .getByRole('link', { name, exact: true })
    .click()
}

async function openNonCurrentDataPanel(page: Page) {
  await page
    .locator('.side-panel-rail')
    .getByRole('button', { name: 'Non-current data', exact: true })
    .click()
}

function sidePanel(page: Page) {
  return page.locator('#main-side-panel').getByRole('complementary')
}

async function expectPanel(page: Page, type: string) {
  await expect(page).toHaveURL(new RegExp(`[?&]sidePanel=${type}(&|$)`))
  await expect(sidePanel(page)).toBeVisible()
}

async function expectNoPanel(page: Page, nodeId: string) {
  await expect(page).toHaveURL(new RegExp(`/node/${nodeId}/reports$`))
  await expect(sidePanel(page)).toHaveCount(0)
}

/** Waits until the node is opened and its settings have been applied. */
async function expectNode(page: Page, nodeId: string) {
  await expect(page).toHaveURL(new RegExp(`/node/${nodeId}/reports(\\?|$)`))
  await page.waitForLoadState('networkidle')
}

function pinButton(page: Page) {
  return sidePanel(page).getByRole('button', { name: /^(Pin|Unpin) panel$/ })
}

function closeButton(page: Page) {
  return page
    .locator('.side-panel-rail')
    .getByRole('button', { expanded: true })
}

test.describe('Side panel from component settings', () => {
  test.beforeEach(async ({ page }) => {
    await mockBackend(page)
  })

  test('opens the configured panel and closes it on a node without a panel', async ({
    page,
  }) => {
    await page.goto(`${base}/none`)
    await expectNode(page, 'none')
    await expectNoPanel(page, 'none')

    await openNode(page, 'Configured')
    await expectPanel(page, 'runTask')

    await openNode(page, 'Not configured')
    await expectNoPanel(page, 'none')
  })

  test('closes an opened panel after switching between configured nodes', async ({
    page,
  }) => {
    await page.goto(`${base}/configured`)
    await expectPanel(page, 'runTask')

    await openNode(page, 'Other')
    await expectPanel(page, 'taskOverview')

    await openNode(page, 'Explicit none')
    await expectNoPanel(page, 'explicit_none')
  })

  test('keeps a manually opened panel on a node without a panel', async ({
    page,
  }) => {
    await page.goto(`${base}/none`)
    await expectNode(page, 'none')
    await openNonCurrentDataPanel(page)
    await expectPanel(page, 'nonCurrentData')

    await openNode(page, 'Explicit none')
    await expectNode(page, 'explicit_none')
    await expectPanel(page, 'nonCurrentData')
  })

  test('keeps a manually opened panel that was switched by a configured node', async ({
    page,
  }) => {
    await page.goto(`${base}/none`)
    await expectNode(page, 'none')
    await openNonCurrentDataPanel(page)
    await expectPanel(page, 'nonCurrentData')

    await openNode(page, 'Configured')
    await expectPanel(page, 'runTask')

    await openNode(page, 'Not configured')
    await expectNode(page, 'none')
    await expectPanel(page, 'runTask')
  })

  test('opens a closed panel again when another configured node is opened', async ({
    page,
  }) => {
    await page.goto(`${base}/configured`)
    await expectPanel(page, 'runTask')

    await closeButton(page).click()
    await expectNoPanel(page, 'configured')

    await openNode(page, 'Other')
    await expectPanel(page, 'taskOverview')
  })

  test('ignores the settings while pinned and keeps the pin after a reload', async ({
    page,
  }) => {
    await page.goto(`${base}/configured`)
    await expectPanel(page, 'runTask')
    await pinButton(page).click()

    await openNode(page, 'Not configured')
    await expectNode(page, 'none')
    await expectPanel(page, 'runTask')

    await page.reload()
    await expectPanel(page, 'runTask')
    await expect(pinButton(page)).toHaveAttribute('aria-pressed', 'true')

    await openNode(page, 'Other')
    await expectNode(page, 'configured_other')
    await expectPanel(page, 'runTask')
  })

  test('releases the pin when the panel is closed', async ({ page }) => {
    await page.goto(`${base}/configured`)
    await expectPanel(page, 'runTask')
    await pinButton(page).click()

    await closeButton(page).click()
    await expectNoPanel(page, 'configured')

    await openNode(page, 'Other')
    await expectPanel(page, 'taskOverview')
    await expect(pinButton(page)).toHaveAttribute('aria-pressed', 'false')
  })

  test('prefers the panel in the URL over the settings', async ({ page }) => {
    await page.goto(`${base}/configured?sidePanel=nonCurrentData`)
    await expectNode(page, 'configured')
    await expectPanel(page, 'nonCurrentData')
  })

  test('falls back to the settings for an unknown panel in the URL', async ({
    page,
  }) => {
    await page.goto(`${base}/configured?sidePanel=unknown`)
    await expectPanel(page, 'runTask')
  })
})

test('resizes the side panel and keeps the width after a reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 800 })
  await mockBackend(page)
  await page.goto(`${base}/configured`)
  await expectPanel(page, 'runTask')
  const width = async () => (await sidePanel(page).boundingBox())!.width
  const before = await width()

  const handle = page.getByRole('separator', { name: 'Resize side panel' })
  const drag = async (by: number) => {
    const box = (await handle.boundingBox())!
    await page.mouse.move(box.x, box.y + 200)
    await page.mouse.down()
    await page.mouse.move(box.x + by, box.y + 200, { steps: 5 })
    await page.mouse.up()
  }
  await drag(-60)
  await expect.poll(width).toBeCloseTo(before + 60, -1)

  await page.reload()
  await expectPanel(page, 'runTask')
  await expect.poll(width).toBeCloseTo(before + 60, -1)

  // On a laptop the content keeps 840px, however far the handle goes
  await drag(-300)
  const content = page
    .locator('[data-name="ui-main"] [data-slot="resizable-panel"]')
    .first()
  await expect
    .poll(async () => (await content.boundingBox())!.width)
    .toBeCloseTo(840, 0)
  const widest = await width()
  expect(widest).toBeGreaterThan(before + 60)

  // Closed, the view gets all the room; on a small screen the panel does
  await closeButton(page).click()
  await expect(handle).toHaveCount(0)
  await openNode(page, 'Other')
  await expectPanel(page, 'taskOverview')
  await expect.poll(width).toBeCloseTo(widest, -1)
  await page.setViewportSize({ width: 700, height: 800 })
  await expect.poll(width).toBeCloseTo(700, -1)
  await expect(handle).toHaveCount(0)
})

test('mobile navigation keeps its sidebar across dismissal and resizing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockBackend(page)
  await page.goto(`${base}/none`)
  // The redirect to the reports of the node closes the navigation
  await expectNode(page, 'none')
  const toggle = page.getByRole('button', { name: 'Toggle navigation' })
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  const sidebar = navigation.locator('#web-oc-sidebar-target')
  await expect(sidebar).not.toBeEmpty()
  await page.keyboard.press('Escape')
  await expect(navigation).toBeHidden()
  await toggle.click()
  await expect(sidebar).not.toBeEmpty()
  await navigation.getByRole('link', { name: 'Other', exact: true }).click()
  await expectPanel(page, 'taskOverview')
  await expect(navigation).toBeHidden()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(navigation).toBeVisible()
  await expect(sidebar).not.toBeEmpty()
})
