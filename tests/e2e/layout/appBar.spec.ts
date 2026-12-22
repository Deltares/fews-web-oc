import { test, expect, type Page } from '@playwright/test'

const nodes = [
  {
    id: 'many',
    name: 'Water level forecast for the whole river',
    reportDisplay: { reports: [] },
    displayGroups: [{ displayId: 'x' }],
    gridDisplaySelection: { plotId: 'p' },
    documentDisplayId: 'd',
    dataAnalysisDisplayId: 'a',
    logDisplay: { id: 'l' },
  },
  {
    id: 'three',
    name: 'Water level forecast',
    reportDisplay: { reports: [] },
    displayGroups: [{ displayId: 'x' }],
    gridDisplaySelection: { plotId: 'p' },
  },
  { id: 'one', name: 'Discharge', reportDisplay: { reports: [] } },
]
const color = '#d32f2f'

async function open(page: Page, width: number, node = 'three') {
  await page.setViewportSize({ width, height: 700 })
  await page.route('**/fewspiservice/v1/**', (route) => route.abort())
  await page.route(
    '**/fewspiservice/v1/weboc/config?documentFormat=PI_JSON',
    (route) =>
      route.fulfill({
        json: {
          general: {
            sidePanel: {
              taskOverview: { enabled: true },
              runTask: { enabled: true },
            },
          },
          components: [
            {
              id: 't',
              type: 'TopologyDisplay',
              title: 'Topology',
              showInNavigationMenu: true,
              showActiveThresholdCrossingsForFilters: true,
              topologyDisplayNodes: nodes.map(({ id }) => id),
            },
          ],
        },
      }),
  )
  await page.route('**/fewspiservice/v1/topology/nodes*', (route) =>
    route.fulfill({ json: { topologyNodes: nodes } }),
  )
  await page.route('**/fewspiservice/v1/topology/thresholds*', (route) =>
    route.fulfill({
      json: {
        topologyNodes: nodes.map(({ id }) => ({
          id,
          levelThresholdCrossings: [{ warningLevelId: 'w', color }],
          levelThresholdWarningLevels: [
            {
              id: 'w',
              name: 'Alarm',
              severity: 3,
              color,
              parameterWarningLevelCount: [{ id: 'H', count: 4 }],
            },
          ],
        })),
      },
    }),
  )
  await page.goto(`/topology/t/node/${node}/reports`)
  const bar = page.getByRole('banner', { name: 'Application header' })
  await expect(
    page.getByRole('button', { name: 'Thresholds' }).first(),
  ).toBeVisible()
  return bar
}

test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const width of [320, 375, 639, 640, 700, 767, 768, 900]) {
    for (const node of ['three', 'many']) {
      test(`is one row of equal buttons at ${width}px, ${node} views`, async ({
        page,
      }) => {
        const bar = await open(page, width, node)
        const box = await bar.boundingBox()
        expect(box!.height).toBe(56)
        const result = await bar.evaluate((element) => {
          const buttons = [...element.querySelectorAll('button, nav a')]
          return {
            overflow: element.scrollWidth - element.clientWidth,
            heights: [...new Set(buttons.map((b) => b.clientHeight + 2))],
            corners: [
              ...new Set(buttons.map((b) => getComputedStyle(b).borderRadius)),
            ],
          }
        })
        expect(result).toEqual({
          overflow: 0,
          heights: [44],
          corners: ['4px'],
        })
      })
    }
  }

  test('switches the view from the title', async ({ page }) => {
    const bar = await open(page, 375)
    const title = bar.getByRole('button', { name: /^Water level forecast/ })
    await title.click()
    const current = page.getByRole('menuitem', { name: 'Reports' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await page.getByRole('menuitem', { name: 'Charts' }).click()
    await expect(page).toHaveURL(/\/node\/three\/series/)
    await expect(title).toContainText('Charts')
    // The text keeps its contrast with the navy bar after a rerender
    await expect(bar).toHaveCSS('color', 'rgb(255, 255, 255)')
  })

  test('shows only the title for one view', async ({ page }) => {
    const bar = await open(page, 375, 'one')
    await expect(bar.getByText('Discharge')).toBeVisible()
    await expect(bar.getByRole('button', { name: /^Discharge/ })).toHaveCount(0)
  })

  test('has time, side panels and settings in the menu', async ({ page }) => {
    const bar = await open(page, 375)
    const more = bar.getByRole('button', { name: 'More', exact: true })
    for (const [item, dialogName] of [
      [/^Time control/, 'Time control'],
      ['Settings', 'Settings'],
    ] as const) {
      await more.click()
      await page.getByRole('menuitem', { name: item }).click()
      const dialog = page.getByRole('dialog', { name: dialogName })
      await expect(dialog).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(more).toBeFocused()
    }
    await more.click()
    await page.getByRole('menuitem', { name: 'Run tasks' }).click()
    await expect(page).toHaveURL(/sidePanel=runTask/)
  })

  test('has the logo at the top of the navigation', async ({ page }) => {
    const bar = await open(page, 375)
    await expect(page.getByTestId('app-bar-brand')).toHaveCount(0)
    await bar.getByRole('button', { name: 'Toggle navigation' }).click()
    const navigation = page.getByRole('navigation', { name: 'Main navigation' })
    const logo = navigation.getByTestId('app-bar-brand')
    await expect(logo).toBeVisible()
    const box = await navigation.locator('.weboc-drawer-brand').boundingBox()
    expect(box!.y).toBe(0)
    await logo.click()
    await expect(navigation).toBeHidden()
  })
})

test.describe('desktop', () => {
  for (const width of [1024, 1100, 1280, 1600]) {
    for (const node of ['three', 'many']) {
      test(`fits at ${width}px, ${node} views`, async ({ page }) => {
        const bar = await open(page, width, node)
        await expect(
          bar.getByRole('navigation', { name: 'Views' }),
        ).toBeVisible()
        expect(await bar.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0)
      })
    }
  }

  test('names the views and has the logo in the bar', async ({ page }) => {
    const bar = await open(page, 1280)
    const views = bar.getByRole('navigation', { name: 'Views' })
    await expect(views.getByText('Reports')).toBeVisible()
    await expect(views.getByRole('link', { name: 'Reports' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(bar.getByTestId('app-bar-brand')).toBeVisible()
  })
})
