import {
  expect,
  test,
  type Page,
  type PlaywrightTestArgs,
} from '@playwright/test'

type Mount = Parameters<Parameters<typeof test>[2]>[0]['mount']

/**
 * Every text of the screen, also of its labels and placeholders, on its own
 */
function textsOf(page: Page) {
  return page.evaluate(() => {
    const texts = new Set<string>()
    const add = (text: string | null) => {
      const trimmed = text?.replace(/\s+/g, ' ').trim()
      if (trimmed) texts.add(trimmed)
    }
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    )
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement
      if (parent?.closest('script, style')) continue
      if (parent?.checkVisibility()) add(walker.currentNode.textContent)
    }
    for (const element of document.body.querySelectorAll('*')) {
      for (const name of ['aria-label', 'title', 'placeholder', 'alt']) {
        add(element.getAttribute(name))
      }
    }
    return [...texts]
  })
}

/**
 * Switches the open screen to German and returns the texts which stayed as
 * they were, besides those the screen gets from its data
 */
async function keptInGerman(page: Page, data: RegExp) {
  const english = new Set(await textsOf(page))
  await page.evaluate(() => (window as any).setLanguage('de'))
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const german = await textsOf(page)
  return german.filter(
    (text) =>
      english.has(text) &&
      // Words, not numbers, units or symbols
      /\p{L}{3}/u.test(text.replace(data, '')),
  )
}

async function mockWebService(page: Page) {
  await page.route('**/test-fews/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/locations')) {
      return route.fulfill({
        json: {
          type: 'FeatureCollection',
          features: ['North', 'South'].map((name, index) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [index / 100, 52] },
            properties: { locationId: name, locationName: `${name} gauge` },
          })),
        },
      })
    }
    if (path.endsWith('/parameters')) {
      return route.fulfill({
        json: {
          timeSeriesParameters: [
            { id: 'H', name: 'Water level' },
            { id: 'Q', name: 'Discharge' },
          ],
        },
      })
    }
    if (path.endsWith('/timeseries')) {
      return route.fulfill({
        json: {
          timeSeries: [
            { header: { locationId: 'North', parameterId: 'H' } },
            { header: { locationId: 'South', parameterId: 'Q' } },
          ],
        },
      })
    }
    return route.fulfill({ json: {} })
  })
}

/** The data download page asks for the locations as a list, not as GeoJSON */
async function openDownload(page: Page, mount: Mount) {
  await mockWebService(page)
  await page.route('**/test-fews/**/locations**', (route) =>
    route.fulfill({
      json: {
        locations: ['North', 'South'].map((name) => ({
          locationId: name,
          locationName: `${name} gauge`,
          attributes: [{ id: 'region', value: 'Delta' }],
        })),
      },
    }),
  )
  const component = await mount('download/DataDownloadDisplayComponent/Default')
  await expect(component.getByText('North').first()).toBeVisible()
  return component
}

// The formats and "Format" are the same in German, and the example of the
// smart query stays in words its rules understand
const downloadData =
  /(North|South)( gauge)?|Region|Delta|FORMAT|Format|CSV|SSV|JSON|PI-XML|water level and discharge at Lobith, last 7 days|timeseries_\S+|UTC/g

test('data download', async ({ mount, page }) => {
  await openDownload(page, mount)

  expect(await keptInGerman(page, downloadData)).toEqual([])
})

test('a filled download basket', async ({ mount, page }) => {
  const component = await openDownload(page, mount)
  await component.getByText('H', { exact: true }).click()
  await component.getByText('North', { exact: true }).click()
  const dates = component.getByRole('spinbutton')
  await dates.nth(0).click()
  await page.keyboard.type('010120260000')
  await dates.nth(5).click()
  await page.keyboard.type('020120260000')
  await component.getByRole('button', { name: 'Add to basket' }).click()
  await expect(component.getByLabel('File name')).toBeVisible()

  // The bar of selection changes keeps the dates as written at the change
  const data = new RegExp(
    `${downloadData.source}|\\.csv|1 Jan 2026, 00:00 – 2 Jan 2026, 00:00`,
    'g',
  )
  expect(await keptInGerman(page, data)).toEqual([])
  await expect(
    component.getByText('1. Jan. 2026, 00:00 – 2. Jan. 2026, 00:00'),
  ).toBeVisible()
})

test('data analysis', async ({ mount, page }) => {
  await mockWebService(page)
  const component = await mount('analysis/AnalysisDisplayComponent/Default', {
    withChart: true,
  })
  await expect(
    component.getByRole('button', { name: /^Water level at the gauges/ }),
  ).toBeVisible()

  expect(
    await keptInGerman(
      page,
      // A narrow legend puts the last word of a series name on its own
      /Story collection|Water level( .*)?|^observed$|Discharge|Rivers|Coast|(North|South)( gauge)?/g,
    ),
  ).toEqual([])
})

test('products', async ({ mount, page }) => {
  await page.route('**/test-fews/**', (route) => route.fulfill({ body: '' }))
  const component = await mount('products/ProductsBrowserTable/Reports')
  await expect(component.getByText('Summary.pdf')).toBeVisible()

  expect(
    // "Filter" is German too
    await keptInGerman(
      page,
      /Summary\.pdf|Forecast\.png|Alex|Name|Author|Filter/g,
    ),
  ).toEqual([])
})

test('what-if scenarios', async ({ mount, page }) => {
  await page.route('**/test-fews/**', (route) =>
    route.fulfill({
      json: route.request().url().includes('whatiftemplates')
        ? {
            whatIfTemplates: [
              { id: 'template', name: 'Template', properties: [] },
            ],
          }
        : {},
    }),
  )
  const component = await mount('tasksdisplay/WhatIfDisplay/Default', {
    hideTimeZeroSelect: false,
  })
  await expect(component.getByRole('button', { name: 'Submit' })).toBeVisible()
  await page.waitForLoadState('networkidle')

  expect(await keptInGerman(page, /Template|Workflow|Temporary|UTC/g)).toEqual(
    [],
  )
})

test('the form to upload a product', async ({ mount, page }) => {
  const component = await mount('products/UploadProductForm/Upload')
  await expect(component.getByText('Author', { exact: true })).toBeVisible()

  expect(await keptInGerman(page, /$^/g)).toEqual([])
  // The messages of a check are made in the language of that moment
  await component
    .getByRole('button', { name: 'Hochladen', exact: true })
    .click()
  await expect(component.getByText('Ein Autor ist erforderlich')).toBeVisible()
})

for (const [name, tab] of [
  ['correlation', 'Correlation'],
  ['resampling', 'Time resampling'],
]) {
  test(`the ${name} tool of data analysis`, async ({ mount, page }) => {
    await mockWebService(page)
    const component = await mount('analysis/AnalysisDisplayComponent/Default', {
      withChart: true,
    })
    await component
      .getByRole('button', { name: 'Analysis', exact: true })
      .click()
    await page.getByRole('tab', { name: tab }).click()

    expect(
      await keptInGerman(
        page,
        // Minimum and Maximum are the same in German
        /Story collection|Water level( .*)?|^observed$|Discharge|(North|South)( gauge)?|Minimum|Maximum/g,
      ),
    ).toEqual([])
    // The labels of the tabs change, the chosen one stays
    await expect(page.getByRole('tab', { selected: true })).toHaveText(
      name === 'correlation' ? 'Korrelation' : 'Zeitliche Aggregation',
    )
  })
}

test('a hidden column stays hidden in another language', async ({
  mount,
  page,
}) => {
  await page.route('**/test-fews/**', (route) => route.fulfill({ body: '' }))
  const component = await mount('products/ProductsBrowserTable/Translated')
  const author = component.getByRole('columnheader', { name: 'Author' })
  await expect(author).toBeVisible()
  await component.getByRole('button', { name: 'View Columns' }).click()
  await page.getByRole('checkbox', { name: 'Author' }).click()
  await expect(author).toHaveCount(0)

  await page.evaluate(() => (window as any).setLanguage('de'))
  await expect(
    component.getByRole('columnheader', { name: 'Erstellt' }),
  ).toBeVisible()
  await expect(component.getByRole('columnheader')).toHaveCount(3)
})
