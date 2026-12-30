import { expect, test, type Page } from '@playwright/test'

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

test('data download', async ({ mount, page }) => {
  await mockWebService(page)
  // This page asks for the locations as a list, not as GeoJSON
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

  expect(
    await keptInGerman(
      page,
      // The formats and "Format" are the same in German
      /(North|South)( gauge)?|Region|Delta|FORMAT|Format|CSV|SSV|JSON|PI-XML/g,
    ),
  ).toEqual([])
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
      /Story collection|Water level( .*)?|Discharge|Rivers|Coast|(North|South)( gauge)?/g,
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
