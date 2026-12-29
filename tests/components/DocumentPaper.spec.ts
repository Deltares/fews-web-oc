import { expect, test, type Locator, type Page } from '@playwright/test'
import { mockDashboardWebService } from './dashboardMocks'

const story = (name: string) => `general/DocumentPaper/${name}`

const WHITE = [255, 255, 255]
/** 80% of white. Black on it is 13:1. */
const DIMMED = [204, 204, 204]
const WARNING = [255, 140, 0]
const DARK = [17, 24, 39]

const page = (style = '', head = '') =>
  `<!doctype html><html lang="en"><head><title>Bulletin</title>${head}
  <style>body { margin: 0; padding: 60px 20px; font-family: sans-serif }
  .warning { width: 200px; height: 40px; background: rgb(255, 140, 0) }${style}</style>
  </head><body><h1>Bulletin</h1><p id="text">Water levels are high.</p>
  <div class="warning">Warning</div>
  <div style="height: 900px"></div><p>End of the bulletin</p></body></html>`

const svg = (paper: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${paper}"/><path d="M0 250 L200 100 L400 180 L600 60" fill="none" stroke="navy" stroke-width="3"/></svg>`

const white = page()
/** Each is dark in another way */
const ownDark = {
  'a dark background': page('body { background: #111827; color: white }'),
  'a dark background in another colour space': page(
    'html { background: oklch(0.2 0.03 260); color: white }',
  ),
  'color-scheme: dark': page(':root { color-scheme: dark }'),
  'a meta element for the dark colour scheme': page(
    '',
    '<meta name="color-scheme" content="dark">',
  ),
  'rules for a browser with a dark colour scheme': page(
    '@media (prefers-color-scheme: dark) { body { background: #111827; color: white } }',
  ),
}

interface Documents {
  html?: string
  file?: string
  image?: string
}

/** Answers for every display that asks for a document */
async function serve(page: Page, options: Documents = {}) {
  const { html = white, file = 'report.html', image = svg('white') } = options
  await page.route('**/test-fews/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/reports')) {
      const key = {
        moduleInstanceId: 'Bulletin',
        taskRunId: 'run',
        reportId: 1,
      }
      const item = { ...key, timeZero: '2026-12-24T00:00:00Z', isCurrent: true }
      const report = {
        moduleInstanceId: 'Bulletin',
        moduleInstanceName: 'Bulletin',
        mimeType: 'text/html',
        items: [item],
      }
      return route.fulfill({ json: { reports: [report] } })
    }
    if (url.pathname.includes('/archive/productsmetadata')) {
      const product = {
        version: '1',
        areaId: 'Basin',
        sourceId: 'Forecasts',
        relativePathMetaDataFile: 'metaData.xml',
        relativePathProducts: [file],
        dataSetCreationTime: '2026-12-24T09:00:00Z',
        timeZero: '2026-12-24T09:00:00Z',
        attributes: [
          { key: 'productId', value: 'bulletin' },
          { key: 'name', value: 'Bulletin' },
        ],
      }
      return route.fulfill({ json: { productsMetadata: [product] } })
    }
    const path = url.searchParams.get('relativePath') ?? url.pathname
    if (path.endsWith('.png')) {
      return route.fulfill({ body: image, contentType: 'image/svg+xml' })
    }
    if (path.endsWith('.html') || url.pathname.endsWith('/report')) {
      return route.fulfill({ body: html, contentType: 'text/html' })
    }
    return route.fulfill({ json: { permissions: [] } })
  })
}

/** The colour on the screen, at a position in the element */
async function colorAt(element: Locator, x: number, y: number) {
  const box = (await element.boundingBox())!
  const image = await element.page().screenshot({
    clip: {
      x: Math.round(box.x + x),
      y: Math.round(box.y + y),
      width: 1,
      height: 1,
    },
  })
  return element.page().evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes]))
    const context = new OffscreenCanvas(1, 1).getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
  }, image.toString('base64'))
}

/** At the top left corner of every document there is only paper */
const expectPaper = (element: Locator, color: number[]) =>
  expect.poll(() => colorAt(element, 14, 14)).toEqual(color)

const button = (component: Locator) =>
  component.page().getByRole('button', { name: 'Original paper' })

const kinds: {
  name: string
  story: string
  selector: string
  documents?: Documents
  props?: object
}[] = [
  { name: 'server report', story: 'ServerReport', selector: 'iframe' },
  { name: 'product', story: 'Product', selector: 'iframe' },
  {
    name: 'image product',
    story: 'Product',
    selector: 'img[alt="Bulletin"]',
    documents: { file: 'chart.png' },
  },
  { name: 'more info', story: 'MoreInfo', selector: 'iframe' },
  { name: 'product in an analysis', story: 'Analysis', selector: 'iframe' },
  {
    name: 'dynamic report',
    story: 'DynamicReport',
    selector: '.dynamic-report-root',
    props: { html: white },
  },
]

for (const kind of kinds) {
  test(`${kind.name}: dimmed in the dark theme, with a button for the original`, async ({
    mount,
    page,
  }) => {
    await serve(page, kind.documents)
    const component = await mount(story(kind.story), kind.props)
    const paper = page.locator(kind.selector)
    await expectPaper(paper, DIMMED)

    // Nothing of it in print
    await page.emulateMedia({ media: 'print' })
    await expect(paper).toHaveCSS('filter', 'none')
    await page.emulateMedia({ media: 'screen' })
    await expect(paper).toHaveCSS('filter', 'brightness(0.8)')

    await expect(button(component)).toHaveAttribute('aria-pressed', 'false')
    await button(component).click()
    await expectPaper(paper, WHITE)
    await expect(button(component)).toHaveAttribute('aria-pressed', 'true')
    await expect(button(component)).toBeFocused()
    await button(component).click()
    await expectPaper(paper, DIMMED)
  })

  test(`${kind.name}: unchanged in the light theme`, async ({
    mount,
    page,
  }) => {
    await serve(page, kind.documents)
    const component = await mount(story(kind.story), {
      ...kind.props,
      theme: 'light',
    })
    const paper = page.locator(kind.selector)
    await expectPaper(paper, WHITE)
    await expect(paper).toHaveCSS('filter', 'none')
    await expect(button(component)).toHaveCount(0)
  })
}

test('a colour keeps its hue', async ({ mount, page }) => {
  await serve(page)
  await mount(story('ServerReport'))
  const paper = page.locator('iframe')
  await expectPaper(paper, DIMMED)
  const box = (await paper.contentFrame().locator('.warning').boundingBox())!
  const frame = (await paper.boundingBox())!
  const color = await colorAt(paper, box.x - frame.x + 190, box.y - frame.y + 5)
  expect(color).toEqual(WARNING.map((channel) => Math.round(channel * 0.8)))
})

test.describe('a document with a dark style of its own', () => {
  test.use({ colorScheme: 'dark' })

  for (const [name, html] of Object.entries(ownDark)) {
    for (const kind of ['ServerReport', 'MoreInfo']) {
      test(`${kind}: ${name}`, async ({ mount, page }) => {
        await serve(page, { html })
        const component = await mount(story(kind))
        const paper = page.locator('iframe')
        await expect(paper).toHaveCSS('filter', 'none')
        const [red] = await colorAt(paper, 14, 14)
        expect(red).toBeLessThan(40)
        await expect(button(component)).toHaveCount(0)
      })
    }
  }

  test('a dark image', async ({ mount, page }) => {
    await serve(page, { file: 'chart.png', image: svg('#111827') })
    const component = await mount(story('Product'))
    await expectPaper(page.getByRole('img', { name: 'Bulletin' }), DARK)
    await expect(button(component)).toHaveCount(0)
  })

  test('white paper on a dark page is dimmed', async ({ mount, page }) => {
    await serve(page, {
      html: white.replace(
        'body {',
        'html { background: #222 } body { background: white;',
      ),
    })
    await mount(story('ServerReport'))
    await expectPaper(page.locator('iframe'), DIMMED)
  })

  for (const [name, style] of [
    [
      'rules for the dark theme',
      '.dark :scope { background: #111827; color: white }',
    ],
    ['a dark paper', ':scope { background: #111827; color: white }'],
  ]) {
    test(`a dynamic report with ${name}`, async ({ mount, page }) => {
      const component = await mount(story('DynamicReport'), {
        html: `<head><style>${style}</style></head><body><h1>Bulletin</h1></body>`,
      })
      const report = page.locator('.dynamic-report-root')
      await expectPaper(report, DARK)
      await expect(report).toHaveCSS('filter', 'none')
      await expect(button(component)).toHaveCount(0)
    })
  }
})

test('more info: the page gets the class dark, also after a link', async ({
  mount,
  page,
}) => {
  await serve(page, {
    html: white
      .replace(
        'body {',
        '.dark body { background: #111827; transition: background 0.2s } body {',
      )
      .replace('End of', '<a href="other.html" id="link">Other</a> End of'),
  })
  const component = await mount(story('MoreInfo'))
  const paper = page.locator('iframe')
  const root = paper.contentFrame().locator('html')
  await expect(root).toHaveClass('dark')
  await expectPaper(paper, DARK)
  await expect(button(component)).toHaveCount(0)

  await paper.contentFrame().locator('#link').click()
  await expect(root).toHaveClass('dark')
  await expectPaper(paper, DARK)

  await mount(story('MoreInfo'), { theme: 'light' })
  await expect(root).not.toHaveClass('dark')
  await expectPaper(paper, WHITE)
})

test('more info: a page keeps the class dark of its own', async ({
  mount,
  page,
}) => {
  await serve(page, { html: white.replace('lang="en"', 'class="dark"') })
  const root = page.locator('iframe').contentFrame().locator('html')
  const expectLoaded = () =>
    expect.poll(() => root.evaluate(() => document.readyState)).toBe('complete')

  await mount(story('MoreInfo'), { theme: 'light' })
  await expectPaper(page.locator('iframe'), WHITE)
  await expectLoaded()
  await expect(root).toHaveClass('dark')

  await mount(story('MoreInfo'), { theme: 'dark' })
  await expectPaper(page.locator('iframe'), DIMMED)
  await mount(story('MoreInfo'), { theme: 'light' })
  await expectPaper(page.locator('iframe'), WHITE)
  await expectLoaded()
  await expect(root).toHaveClass('dark')
})

test('a rule for every span does not make a white page dark', async ({
  mount,
  page,
}) => {
  await serve(page, {
    html: white.replace('body {', 'span { color: #000 !important } body {'),
  })
  const component = await mount(story('ServerReport'))
  await expect(button(component)).toBeVisible()
  await expectPaper(page.locator('iframe'), DIMMED)
})

test('a report does not get the class dark', async ({ mount, page }) => {
  await serve(page)
  await mount(story('ServerReport'))
  await expectPaper(page.locator('iframe'), DIMMED)
  const root = page.locator('iframe').contentFrame().locator('html')
  await expect(root).not.toHaveClass(/dark/)
})

test('a document of another origin is dimmed, whatever it looks like', async ({
  mount,
  page,
}) => {
  await serve(page, { html: ownDark['a dark background'] })
  const component = await mount(story('MoreInfo'), {
    origin: 'http://documents.test',
  })
  const paper = page.locator('iframe')
  await expectPaper(
    paper,
    DARK.map((channel) => Math.round(channel * 0.8)),
  )
  await button(component).click()
  await expectPaper(paper, DARK)
})

test('there is no flash of white while a document loads', async ({
  mount,
  page,
}) => {
  await serve(page)
  let answer = () => {}
  await page.route('**/document.html', async (route) => {
    await new Promise<void>((resolve) => (answer = resolve))
    await route.fallback()
  })
  const component = await mount(story('MoreInfo'))
  const paper = page.locator('iframe')
  await expect(paper).toHaveCSS('filter', 'brightness(0.8)')
  const [red] = await colorAt(paper, 14, 14)
  expect(red).toBeLessThanOrEqual(DIMMED[0])
  // It is not known yet whether there is something to dim
  await expect(button(component)).toHaveCount(0)
  answer()
  await expectPaper(paper, DIMMED)
  await expect(button(component)).toBeVisible()
})

test('the choice is for all documents', async ({ mount, page }) => {
  await serve(page)
  const component = await mount(story('TwoDocuments'), { height: 800 })
  const papers = page.locator('iframe')
  const buttons = button(component)
  for (const index of [0, 1]) await expectPaper(papers.nth(index), DIMMED)
  await buttons.first().click()
  for (const index of [0, 1]) {
    await expectPaper(papers.nth(index), WHITE)
    await expect(buttons.nth(index)).toHaveAttribute('aria-pressed', 'true')
  }
})

test.describe('in a dashboard', () => {
  test.use({ colorScheme: 'dark' })

  test('the button is with those of the panel', async ({ mount, page }) => {
    await mockDashboardWebService(page)
    const component = await mount('dashboard/DashboardDisplay/Panels', {
      theme: 'dark',
    })
    const panels = component.getByTestId('dashboard-panel')
    for (const paper of ['iframe', '.dynamic-report-root']) {
      const panel = panels.filter({ has: page.locator(paper) }).first()
      await expect(panel.locator(paper)).toHaveCSS('filter', 'brightness(0.8)')
      const bars = panel.locator('[data-name="ui-toolbar"]')
      await expect(bars).toHaveCount(1)
      const toggle = bars.getByRole('button', { name: 'Original paper' })
      await expect(toggle).toBeVisible()
      // On the row of the other buttons
      const box = (await toggle.boundingBox())!
      const other = (await bars
        .getByTestId('dashboard-panel-enlarge')
        .boundingBox())!
      expect(Math.abs(box.y - other.y)).toBeLessThan(2)
    }
  })
})

test('follows a change of the theme', async ({ mount, page }) => {
  await serve(page)
  const component = await mount(story('ServerReport'), { theme: 'light' })
  const paper = page.locator('iframe')
  await expectPaper(paper, WHITE)
  await mount(story('ServerReport'), { theme: 'dark' })
  await expectPaper(paper, DIMMED)
  await expect(button(component)).toBeVisible()
  await mount(story('ServerReport'), { theme: 'light' })
  await expectPaper(paper, WHITE)
  await expect(button(component)).toHaveCount(0)
})

test.describe('no trace in what leaves the WebOC', () => {
  const traces = /brightness|filter|dimmed|class="dark/

  test('the editor of a product, and the saved product', async ({
    mount,
    page,
  }) => {
    await serve(page)
    let saved = ''
    await page.route('**/archive/products?**', (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      saved = decodeURIComponent(route.request().postData() ?? '')
      return route.fulfill({ status: 500 })
    })
    const component = await mount(story('Product'))
    await component.getByRole('button', { name: 'edit' }).click()
    const editor = component.locator('.tiptap')
    await expectPaper(
      component.locator('[data-name="ui-theme-provider"]'),
      DIMMED,
    )
    await expect(button(component)).toBeVisible()
    await expect(button(component)).toHaveCSS('margin-right', '4px')
    await editor.getByText('Water levels').click()
    await page.keyboard.type('Now ')
    await component.getByRole('button', { name: 'Save' }).click()
    await expect.poll(() => saved).toContain('Now')
    expect(saved).not.toMatch(traces)
  })

  test('the downloaded product is the file of the server', async ({
    mount,
    page,
  }) => {
    await serve(page)
    const component = await mount(story('Product'))
    await expectPaper(page.locator('iframe'), DIMMED)
    const download = page.waitForEvent('download')
    await component.getByRole('button', { name: 'Download' }).click()
    const stream = await (await download).createReadStream()
    let text = ''
    for await (const chunk of stream) text += chunk
    expect(text).toBe(white)
  })

  test('the editor of a dynamic report, its HTML, its print and a copy', async ({
    mount,
    page,
  }) => {
    await serve(page)
    const component = await mount(story('DynamicReport'), { html: white })
    const report = component.locator('.dynamic-report-root')
    await component.getByRole('button', { name: 'Edit', exact: true }).click()
    await expect(component.locator('.tiptap')).toBeFocused()
    await expect(report).toHaveCSS('filter', 'brightness(0.8)')

    // The copy that another program gets
    await page.keyboard.press('ControlOrMeta+A')
    const copy = await component.locator('.tiptap').evaluate((element) => {
      const clipboardData = new DataTransfer()
      element.dispatchEvent(
        new ClipboardEvent('copy', {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      )
      return clipboardData.getData('text/html')
    })
    expect(copy).toContain('Water levels are high')
    expect(copy).not.toMatch(traces)
    await component.getByRole('button', { name: 'Done' }).click()

    const download = page.waitForEvent('download')
    const exportMenu = component.getByRole('button', { name: 'Export' })
    await exportMenu.click()
    await page.getByRole('menuitem', { name: 'Save as HTML' }).click()
    const stream = await (await download).createReadStream()
    let text = ''
    for await (const chunk of stream) text += chunk
    expect(text).toContain('Water levels are high')
    expect(text).not.toMatch(traces)

    await page.context().addInitScript(() => (globalThis.print = () => {}))
    const popup = page.waitForEvent('popup')
    await exportMenu.click()
    await page.getByRole('menuitem', { name: 'Print or save as PDF' }).click()
    const tab = await popup
    await expect(tab.locator('#text')).toBeVisible()
    expect(await tab.content()).not.toMatch(traces)
    for (const selector of ['html', 'body', '.dynamic-report']) {
      await expect(tab.locator(selector)).toHaveCSS('filter', 'none')
    }
    await tab.close()
  })
})
