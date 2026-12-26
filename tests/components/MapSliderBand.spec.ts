import { test, expect } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'

// Compositing in software, as on a computer without a GPU or a remote desktop
test.use({ launchOptions: { args: ['--disable-gpu'] } })

type Mount = (id: string, props?: object) => Promise<unknown>
type StoryWindow = Window & { storyService: { maps: MapLibreMap[] } }

/** The colour of the made-up base map, see MapState.story */
const land = [233, 234, 234]

test('draws the map up to the toolbar, above the time slider', async ({
  mount,
  page,
}) => {
  await (mount as Mount)('spatialdisplay/MapState/Default', { framed: true })
  await expect(page.locator('.spatial-display__slider')).toBeVisible()
  const map = (await page.locator('canvas.maplibregl-canvas').boundingBox())!

  // What is on screen: reading the canvas itself would not show the fault
  const getColour = async () => {
    const png = await page.screenshot({ scale: 'css' })
    return page.evaluate(
      async ({ bytes, x, y }) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
        const context = new OffscreenCanvas(x + 1, y + 1).getContext('2d')!
        context.drawImage(image, 0, 0)
        return [...context.getImageData(x, y, 1, 1).data.slice(0, 3)]
      },
      { bytes: [...png], x: map.x + 8, y: map.y + 8 },
    )
  }

  // The fault shows once the map is at rest, with its picture
  await expect
    .poll(() =>
      page.evaluate(() => {
        const [map] = (window as unknown as StoryWindow).storyService.maps
        return !!map?.loaded()
      }),
    )
    .toBe(true)
  await page.waitForTimeout(500)

  expect(await getColour()).toEqual(land)
})
