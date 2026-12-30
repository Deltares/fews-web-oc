import { expect, test, type Page } from '@playwright/test'
import { mockDashboardWebService } from './dashboardMocks'

/**
 * The key of the threshold levels on a low map of a dashboard. With the side
 * panel closed, only the key says what the icons on the map mean.
 */
const story = 'dashboard/DashboardDisplay/Panels'

async function mountMap(
  mount: (story: string, props?: object) => Promise<unknown>,
  page: Page,
  [width, height]: readonly [number, number],
  { depths = true, ...props }: { depths?: boolean; [name: string]: unknown },
) {
  await page.setViewportSize({ width: width + 40, height: height + 40 })
  await mockDashboardWebService(page, { depths })
  await mount(story, { width, height, map: true, locations: true, ...props })
  await expect(page.locator('.threshold-key')).toBeVisible()
  // In one column it can be below what is in view
  await page.locator('.maplibregl-map').evaluate((map) => {
    map.closest('.dashboard-panel')!.scrollIntoView({ block: 'end' })
  })
  if (depths) {
    await expect(page.locator('.elevation-slider')).toBeAttached()
  }
}

/** What of the key can't be seen or clicked, and what leaves the map */
const getFaults = (page: Page) =>
  page.evaluate(() => {
    const faults: string[] = []
    const find = (selector: string) =>
      document.querySelector<HTMLElement>(selector)!
    const key = find('.threshold-key')
    const isOnTop = (element: Element) => {
      const box = element.getBoundingClientRect()
      const points = [0.1, 0.5, 0.9].flatMap((x) =>
        [0.1, 0.5, 0.9].map((y) => [x, y]),
      )
      return points.every(([x, y]) =>
        element.contains(
          document.elementFromPoint(
            box.left + x * box.width,
            box.top + y * box.height,
          ),
        ),
      )
    }
    const button = key.querySelector('button[aria-expanded]')
    if (!isOnTop(key)) faults.push('the key is not whole')
    if (!button || !isOnTop(button)) faults.push('the button is covered')
    const icons = [...key.querySelectorAll('img, svg')].filter((icon) =>
      icon.checkVisibility(),
    )
    if (icons.length === 0) faults.push('no icons')

    const map = find('.maplibregl-map').getBoundingClientRect()
    const plate = find('.map-legend__plate').getBoundingClientRect()
    // Half a pixel, as the panel can have a height of 139.5 px
    if (
      plate.top < map.top - 0.5 ||
      plate.bottom > map.bottom + 0.5 ||
      plate.left < map.left - 0.5 ||
      plate.right > map.right + 0.5
    ) {
      faults.push('the legend is not on the map')
    }
    return faults
  })

const expectWholeKey = (page: Page, message?: string) =>
  expect.poll(() => getFaults(page), message).toEqual([])

for (const layout of ['framed', 'classic']) {
  for (const size of [
    [667, 375],
    [740, 360],
    [844, 390],
    [667, 331],
  ] as const) {
    for (const depths of [true, false]) {
      const slider = depths ? 'with' : 'without'
      test(`is whole on a phone of ${size.join('x')}, ${layout}, ${slider} depths`, async ({
        mount,
        page,
      }) => {
        await mountMap(mount, page, size, { depths, layout, density: 'touch' })
        await expectWholeKey(page)
      })
    }
  }
}

for (const { name, size, density, panelHeight } of [
  { name: 'in one column', size: [320, 640], density: 'touch' },
  { name: 'on a low tablet', size: [800, 500], density: 'touch' },
  {
    name: 'in a desktop panel of 150 px',
    size: [1200, 384],
    density: 'compact',
    panelHeight: 150,
  },
  {
    name: 'in a narrow desktop panel of 150 px',
    size: [900, 384],
    density: 'compact',
    panelHeight: 150,
  },
  {
    name: 'in a narrow desktop panel of 188 px',
    size: [900, 460],
    density: 'compact',
    panelHeight: 188,
  },
] as const) {
  test(`can be unfolded and folded ${name}`, async ({ mount, page }) => {
    await mountMap(mount, page, size, { density })
    if (panelHeight) {
      const panel = page.locator('.dashboard-panel', {
        has: page.locator('.maplibregl-map'),
      })
      await expect
        .poll(async () => Math.round((await panel.boundingBox())!.height))
        .toBe(panelHeight)
    }
    const button = page.locator('.threshold-key button[aria-expanded]')
    // Where it starts depends on the room
    if ((await button.getAttribute('aria-expanded')) === 'true') {
      await button.click()
    }
    for (const isUnfolded of [false, true, false]) {
      await expect(button).toHaveAttribute('aria-expanded', `${isUnfolded}`)
      await expectWholeKey(page, isUnfolded ? 'unfolded' : 'folded')
      await button.click()
    }
  })
}
