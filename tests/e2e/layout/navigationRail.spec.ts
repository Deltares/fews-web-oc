import { test, expect, type Page } from '@playwright/test'

const nodes = ['Water level', 'Discharge', 'Rainfall'].map((name, i) => ({
  id: `n${i}`,
  name,
  gridDisplaySelection: { plotId: 'p' },
}))

const layer = {
  name: 'p',
  title: 'Water level',
  times: ['2026-01-01T00:00:00Z', '2026-01-01T01:00:00Z'],
  boundingBox: {
    crs: 'EPSG:3857',
    minx: '300000',
    miny: '6500000',
    maxx: '800000',
    maxy: '7100000',
  },
  styles: [],
}

async function openMap(page: Page, density: string) {
  const settings = [
    { id: 'ui.sidebar-style', type: 'oneOfMultiple', value: 'minimal' },
    { id: 'ui.density', type: 'oneOfMultiple', value: density },
  ]
  await page.addInitScript(
    (value) => localStorage.setItem('weboc-user-settings-v1.0.0', value),
    JSON.stringify(settings),
  )
  await page.setViewportSize({ width: 1280, height: 750 })
  await page.route('**/FewsWebServices/**', (route) => {
    const url = route.request().url()
    if (url.includes('/weboc/config'))
      return route.fulfill({
        json: {
          general: { sidePanel: { taskOverview: { enabled: true } } },
          components: [
            {
              id: 't',
              type: 'TopologyDisplay',
              title: 'Topology',
              showInNavigationMenu: true,
              topologyDisplayNodes: nodes.map(({ id }) => id),
            },
          ],
        },
      })
    if (url.includes('/topology/nodes'))
      return route.fulfill({ json: { topologyNodes: nodes } })
    if (url.includes('GetCapabilities'))
      return route.fulfill({ json: { layers: [layer] } })
    return route.abort()
  })
  await page.goto('/topology/t/node/n0/map/p')
  await expect(page.locator('.datetime-slider')).toBeVisible()
}

for (const density of ['compact', 'comfortable', 'touch']) {
  test(`navigation rail is as wide as the side panel rail, ${density}`, async ({
    page,
  }) => {
    await openMap(page, density)
    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    const width = await page
      .locator('.side-panel-rail')
      .evaluate((rail) => rail.getBoundingClientRect().width)
    expect(width).toBeGreaterThan(0)
    await expect(nav).toHaveCSS('width', `${width}px`)
  })
}

test('expanded navigation rail is in front of the map and its controls', async ({
  page,
}) => {
  await openMap(page, 'comfortable')
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  await nav.hover()
  await expect(nav).toHaveCSS('width', '320px')

  for (const control of [
    '.mapcomponent__controls-container',
    '.datetime-slider',
  ]) {
    const covered = await page.locator(control).evaluate((element) => {
      const { left, top, height } = element.getBoundingClientRect()
      const hit = document.elementFromPoint(left + 20, top + height / 2)
      return hit?.closest('nav')?.getAttribute('aria-label')
    })
    expect(covered, control).toBe('Main navigation')
  }
})
