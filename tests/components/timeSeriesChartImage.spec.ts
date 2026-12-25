import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'

const story = 'charts/v5/TimeSeriesChartV5/ImageExport'

const copyButton = (component: Locator) =>
  component.getByRole('button', { name: 'Copy image' })
const saveButton = (component: Locator) =>
  component.getByRole('button', { name: 'Save as PNG' })

/** The policy of a deployment, as far as it concerns an image */
async function restrict(page: Page) {
  await page.evaluate(() => {
    const violations: string[] = []
    Object.assign(window, { violations })
    document.addEventListener('securitypolicyviolation', (event) =>
      violations.push(`${event.violatedDirective} ${event.blockedURI}`),
    )
    const meta = document.createElement('meta')
    meta.httpEquiv = 'Content-Security-Policy'
    meta.content =
      "style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'"
    document.head.append(meta)
  })
}

async function save(page: Page, component: Locator) {
  const download = page.waitForEvent('download')
  await saveButton(component).click()
  const file = await download
  const data = await readFile(await file.path())
  return { name: file.suggestedFilename(), data }
}

/** Width and height from the header of a PNG */
const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)]

test('a chart is saved as a PNG named after its title and T0', async ({
  mount,
  page,
}) => {
  const component = await mount(story)
  await expect(component.locator('svg.fews-chart')).toBeVisible()
  await restrict(page)

  const { name, data } = await save(page, component)

  expect(name).toBe('Water level at the Example canal 2026-12-24 0200.png')
  expect(data.subarray(1, 4).toString()).toBe('PNG')
  const [width, height] = size(data)
  expect(width).toBeGreaterThanOrEqual(1280)
  expect(height).toBeGreaterThan(600)
  expect(
    await page.evaluate(
      () => (window as unknown as { violations: string[] }).violations,
    ),
  ).toEqual([])
})

test('many series with long names and a narrow chart still save', async ({
  mount,
  page,
}) => {
  const component = await mount(story, {
    count: 50,
    width: '320px',
    rightAxis: true,
  })
  await expect(component.locator('svg.fews-chart')).toBeVisible()

  const { data } = await save(page, component)

  const [width, height] = size(data)
  expect(width).toBeGreaterThanOrEqual(1280)
  expect(height).toBeGreaterThan(900)
})

test('a copied chart is on the clipboard as a PNG, with a message', async ({
  mount,
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const component = await mount(story)
  await expect(component.locator('svg.fews-chart')).toBeVisible()

  await copyButton(component).click()

  await expect(page.getByText('Image copied')).toBeVisible()
  const types = await page.evaluate(async () =>
    (await navigator.clipboard.read()).flatMap((item) => [...item.types]),
  )
  expect(types).toContain('image/png')
})

test('a blocked clipboard says what to do instead', async ({ mount, page }) => {
  const component = await mount(story)
  await expect(component.locator('svg.fews-chart')).toBeVisible()
  await page.evaluate(() => {
    navigator.clipboard.write = () =>
      Promise.reject(new DOMException('Blocked', 'NotAllowedError'))
  })

  await copyButton(component).click()

  await expect(page.getByText('The image could not be copied.')).toBeVisible()
  await expect(saveButton(component)).toBeEnabled()
})

test('without a clipboard for images there is no button to copy', async ({
  mount,
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, { ClipboardItem: undefined })
  })
  const component = await mount(story)

  await expect(saveButton(component)).toBeVisible()
  await expect(copyButton(component)).toHaveCount(0)
})

test('a chart with a message has no image actions', async ({ mount }) => {
  const component = await mount(story, { failed: true })

  await expect(component.getByText('Loading failed.')).toBeVisible()
  await expect(saveButton(component)).toHaveCount(0)
})

test('the buttons stand below the one to enlarge the chart', async ({
  mount,
}) => {
  const component = await mount(story, { maximizable: true })
  await expect(component.locator('svg.fews-chart')).toBeVisible()
  const enlarge = component.getByRole('button', {
    name: 'Show only this chart',
  })
  const top = async (button: Locator) => (await button.boundingBox())!

  const save = await top(saveButton(component))
  const expand = await top(enlarge)
  expect(save.x).toBeCloseTo(expand.x)
  expect(save.y).toBeGreaterThan(expand.y)
})
