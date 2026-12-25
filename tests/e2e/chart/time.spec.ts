import { test, expect, type Page } from '@playwright/test'

const base = '/topology/early_warning/node'
const url = `${base}/viewer_rivers_level_stations/viewer_rivers_level_stations_forecast/map/waterdepth_sfincs_inland/location/Umgeni_Mouth_level`

/** The main plots of the charts, which share their time axis */
function plots(page: Page) {
  return page.locator('.chart-v5 .chart-container > svg')
}

function timeTicks(page: Page, index: number) {
  return plots(page)
    .nth(index)
    .locator('[data-scale^="x"] [data-axis-ticks] text')
}

/** Shows the default period and returns its time ticks */
async function openCharts(page: Page) {
  await page.goto(url)
  await expect(plots(page)).toHaveCount(2)
  await expect(plots(page).nth(0)).toBeVisible()
  await expect(plots(page).nth(1)).toBeVisible()
  await expect(timeTicks(page, 0)).not.toHaveCount(0)
  const ticks = await timeTicks(page, 0).allTextContents()
  await expect(timeTicks(page, 1)).toHaveText(ticks)
  return ticks
}

/** The plot area of the first chart */
async function plotArea(page: Page) {
  // Not the tint of the future, which is a layer with a name
  const box = await plots(page)
    .first()
    .locator(':scope > rect:not([data-layer])')
    .boundingBox()
  if (!box) throw new Error('Plot area not found or not visible')
  return box
}

/** Both charts show the same time ticks, which differ from `previous` */
async function expectSharedTicksOtherThan(page: Page, previous: string[]) {
  await expect(timeTicks(page, 0)).not.toHaveText(previous)
  const ticks = await timeTicks(page, 0).allTextContents()
  await expect(timeTicks(page, 1)).toHaveText(ticks)
  return ticks
}

test.describe('Default time settings', () => {
  test('should display the same period in all charts', async ({ page }) => {
    const ticks = await openCharts(page)
    expect(ticks.length).toBeGreaterThan(1)
  })

  test('should change time range by dragging on timeline', async ({ page }) => {
    const initialTicks = await openCharts(page)
    const box = await plotArea(page)
    const dragY = box.y + box.height / 2

    await page.mouse.move(box.x + box.width * 0.3, dragY)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.65, dragY, { steps: 10 })
    await page.mouse.up()

    await expectSharedTicksOtherThan(page, initialTicks)
  })

  test('should reset time range by double-clicking on timeline', async ({
    page,
  }) => {
    const initialTicks = await openCharts(page)
    const box = await plotArea(page)
    const startX = box.x + box.width * 0.3
    const dragY = box.y + box.height / 2

    await page.mouse.move(startX, dragY)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.65, dragY, { steps: 10 })
    await page.mouse.up()
    await expectSharedTicksOtherThan(page, initialTicks)

    // Double-click to reset the time range to the default
    await page.mouse.dblclick(startX, dragY)

    await expect(timeTicks(page, 0)).toHaveText(initialTicks)
    await expect(timeTicks(page, 1)).toHaveText(initialTicks)
  })

  test('should pan time range by dragging with Shift key pressed', async ({
    page,
  }) => {
    const initialTicks = await openCharts(page)
    const box = await plotArea(page)
    const middleX = box.x + box.width / 2
    const middleY = box.y + box.height / 2

    // Move 25% of the plot width to the left to go backward in time
    await page.keyboard.down('Shift')
    await page.mouse.move(middleX, middleY)
    await page.mouse.down()
    await page.mouse.move(middleX - box.width / 4, middleY, { steps: 10 })
    await page.mouse.up()
    await page.keyboard.up('Shift')

    await expectSharedTicksOtherThan(page, initialTicks)
  })
})
