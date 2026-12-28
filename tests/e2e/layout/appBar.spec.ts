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

const longPeriod = 'Hydrological year up to the newest forecast'

async function open(
  page: Page,
  width: number,
  node = 'three',
  systemTime?: string,
) {
  await page.setViewportSize({ width, height: 700 })
  await page.route('**/fewspiservice/v1/**', (route) => route.abort())
  await page.route(
    '**/fewspiservice/v1/weboc/config?documentFormat=PI_JSON',
    (route) =>
      route.fulfill({
        json: {
          general: {
            timeSettings: {
              viewPeriodPresets: [
                { label: longPeriod, unit: 'day', start: '-90', end: '0' },
              ],
            },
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
  if (systemTime) {
    await page.route('**/fewspiservice/v1/systemtime*', (route) =>
      route.fulfill({ body: systemTime }),
    )
  }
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

test.describe('a long period next to the time', () => {
  /** Selects the period; what the bar shows, and the search field before */
  async function selectPeriod(
    page: Page,
    width: number,
    node: string,
    systemTime: string,
  ) {
    const bar = await open(page, width, node, systemTime)
    await expect(bar.getByText('--:--')).toHaveCount(0)
    const search = bar.getByRole('button', { name: 'Search' })
    const before = (await search.boundingBox())!.width
    const time = bar.getByRole('button', { name: /^Time control/ })
    await time.click()
    await page.getByRole('button', { name: longPeriod }).click()
    await page.keyboard.press('Escape')
    const dialog = page.getByRole('dialog', { name: 'Time control' })
    await expect(dialog).toBeHidden()
    await expect(time).toContainText(longPeriod)
    return { bar, search, before, time }
  }

  for (const width of [640, 768, 1024, 1280, 1366]) {
    for (const node of ['three', 'many']) {
      test(`fits at ${width}px, ${node} views`, async ({ page }) => {
        // The widest: with the date, as FEWS runs at another time
        await page.clock.setFixedTime('2026-12-27T08:31:00Z')
        const { bar, time } = await selectPeriod(
          page,
          width,
          node,
          '2025-12-27T08:31:00Z',
        )
        await expect(time).toContainText('27 Dec 2025')
        const overlap = await bar.evaluate((element) => {
          const parts = [...element.querySelectorAll('button, a')]
            .map((part) => part.getBoundingClientRect())
            .filter((box) => box.width > 0)
            .sort((a, b) => a.left - b.left)
          return {
            overflow: element.scrollWidth - element.clientWidth,
            overlaps: parts.filter(
              (box, i) => i > 0 && box.left < parts[i - 1].right - 1,
            ).length,
          }
        })
        expect(overlap).toEqual({ overflow: 0, overlaps: 0 })
        const clock = time.locator('[data-name=time-control-clock]')
        const clockBox = (await clock.boundingBox())!
        const timeBox = (await time.boundingBox())!
        expect(clockBox.x).toBeGreaterThanOrEqual(timeBox.x)
        expect(clockBox.x + clockBox.width).toBeLessThanOrEqual(
          timeBox.x + timeBox.width,
        )
      })
    }
  }

  test('takes room from the search field, not from the views', async ({
    page,
  }) => {
    await page.clock.setFixedTime('2026-12-27T08:31:00Z')
    const { bar, search, before } = await selectPeriod(
      page,
      1024,
      'three',
      '2026-12-27T08:31:00Z',
    )
    const views = bar.getByRole('navigation', { name: 'Views' })
    await expect(views.getByText('Reports')).toBeVisible()
    await expect(bar.getByTestId('app-bar-brand')).toBeVisible()
    expect((await search.boundingBox())!.width).toBeLessThanOrEqual(before)
  })
})
