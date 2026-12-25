/** The fixture as a micro frontend in the built WebOC, with mocked services */
import { expect, test, type Page } from '@playwright/test'
import { remoteUrl } from './paths.ts'

const services = '/FewsWebServices/rest/fewspiservice/v1/'

const responses: Record<string, unknown> = {
  'weboc/config': {
    version: '1.0',
    general: {},
    components: [
      {
        id: 'topology',
        type: 'TopologyDisplay',
        name: 'Topology',
        showLeafNodesAsButtons: false,
      },
    ],
  },
  'topology/nodes': {
    topologyNodes: [
      {
        id: 'fixture',
        name: 'Fixture',
        microFrontEnds: [{ id: 'demo' }],
      },
    ],
  },
  microfrontends: {
    microFrontEnds: [
      {
        id: 'demo',
        remoteId: 'ui-fixture',
        componentId: 'demo',
        display: 'main',
        icon: 'mdi-puzzle',
        name: 'Demo',
      },
    ],
  },
  // A translation of the organisation
  'resources/static/locales/de.json': { common: { clear: 'Zurücksetzen' } },
}

// Not the time zone of the WebOC, nor one that a machine runs the test in
test.use({ timezoneId: 'Asia/Tokyo' })

async function openWebOC(page: Page): Promise<string[]> {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.route('**/app-config.json', (route) =>
    route.fulfill({
      json: {
        VITE_FEWS_WEBSERVICES_URL: `${new URL(route.request().url()).origin}/FewsWebServices/`,
        VITE_FEWS_WEBOC_MF_MANIFEST_URL: '/remotes.json',
        VITE_I18N_LOCALE: 'de',
        VITE_BRANDING: { colors: { primary: '#6a1b9a' } },
      },
    }),
  )
  await page.route('**/remotes.json', (route) =>
    route.fulfill({
      json: {
        remotes: [
          { name: 'ui-fixture', entry: `${remoteUrl}/mf-manifest.json` },
        ],
      },
    }),
  )
  await page.route('**/FewsWebServices/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const json = responses[path.replace(services, '').toLowerCase()]
    // The WebOC runs without the other services
    return json === undefined
      ? route.fulfill({ status: 404, body: '' })
      : route.fulfill({ json })
  })
  // The user setting for the time zone
  await page.addInitScript(() => {
    localStorage.setItem(
      'weboc-user-settings-v1.0.0',
      JSON.stringify([{ id: 'ui.timeZone', value: 'UTC' }]),
    )
  })
  await page.goto('/topology/topology/node/fixture/mf')
  await expect(page.getByTestId('demo')).toBeVisible()
  return requests
}

test('a remote uses the instance of the WebOC', async ({ page, request }) => {
  const requests = await openWebOC(page)

  // The files of the remote with its own copies of Vue and the package
  const manifest = await (
    await request.get(`${remoteUrl}/mf-manifest.json`)
  ).json()
  const copies = (
    manifest.shared as { assets: { js: { async: string[] } } }[]
  ).flatMap(({ assets }) => assets.js.async)
  expect(copies.length).toBeGreaterThan(0)
  const loaded = requests.filter((url) => url.startsWith(remoteUrl))
  expect(loaded).not.toEqual([])
  expect(
    loaded.filter((url) => copies.some((file) => url.endsWith(file))),
  ).toEqual([])

  // The language, the translations of the organisation and the time zone
  await page.getByRole('textbox', { name: 'Search' }).fill('x')
  await expect(
    page.getByRole('button', { name: 'Zurücksetzen', exact: true }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('group', { name: 'Moment' })
      .locator('[data-type="hour"]')
      .first(),
  ).toHaveValue('12')
})

test('the built WebOC has no inline styles of its own', async ({ page }) => {
  await page.addInitScript(() => {
    const blocked: string[] = []
    Object.assign(globalThis, { blocked })
    document.addEventListener('securitypolicyviolation', (event) =>
      blocked.push(`${event.effectiveDirective} ${event.sourceFile}`),
    )
  })
  await openWebOC(page)
  const blocked: string[] = await page.evaluate(() =>
    Reflect.get(globalThis, 'blocked'),
  )
  // Only that of the schematic status display, see Deltares/fews-ssd-requests#110
  expect(blocked.filter((entry) => entry.startsWith('style-src'))).toHaveLength(
    1,
  )
  await expect(page.locator('html')).toHaveCSS('--v-theme-primary', /106/)
})

test('a remote follows the theme and the branding', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openWebOC(page)
  const button = page.getByRole('button', { name: 'Notify' })
  const cell = page.locator('td[data-column-id="name"]').first()
  await expect(button).toHaveCSS('background-color', 'rgb(106, 27, 154)')
  await expect(cell).toHaveCSS('background-color', 'rgb(255, 255, 255)')

  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(cell).toHaveCSS('background-color', 'rgb(33, 33, 33)')
})

test('the style sheet of the package does not change the WebOC', async ({
  page,
}) => {
  await openWebOC(page)
  const result = await page.evaluate((remote) => {
    const sheet = [...document.styleSheets].find((candidate) =>
      candidate.href?.startsWith(remote),
    )
    if (!sheet) throw new Error('The remote loaded no style sheet')

    // No transitions, so the styles are final at once
    const still = new CSSStyleSheet()
    still.replaceSync(
      '*, *::before, *::after { transition: none !important; animation: none !important }',
    )
    document.adoptedStyleSheets.push(still)

    const elements = [
      ...document.querySelectorAll('html, body, body *'),
    ].filter((element) => !element.closest('[data-testid="demo"]'))
    const styles = () =>
      elements.map((element) =>
        [null, '::before', '::after'].map((pseudo) => {
          const style = getComputedStyle(element, pseudo)
          return Object.fromEntries(
            [...style].map((name) => [name, style.getPropertyValue(name)]),
          )
        }),
      )
    const tokens = () => {
      const style = getComputedStyle(document.documentElement)
      return ['--ui-brand', '--ui-surface', '--ui-control-height'].map((name) =>
        style.getPropertyValue(name),
      )
    }

    const withSheet = styles()
    const tokensWithSheet = tokens()
    sheet.disabled = true
    const withoutSheet = styles()
    const tokensWithoutSheet = tokens()

    const changes: string[] = []
    withSheet.forEach((parts, index) =>
      parts.forEach((style, part) => {
        for (const [name, value] of Object.entries(style)) {
          const other = withoutSheet[index][part][name]
          if (value !== other) {
            const { tagName, className } = elements[index]
            changes.push(
              `${tagName}.${className} ${name}: ${other} -> ${value}`,
            )
          }
        }
      }),
    )
    return {
      count: elements.length,
      changes,
      tokensWithSheet,
      tokensWithoutSheet,
    }
  }, remoteUrl)

  expect(result.count).toBeGreaterThan(50)
  expect(result.changes).toEqual([])
  expect(result.tokensWithSheet).toEqual(result.tokensWithoutSheet)
})
