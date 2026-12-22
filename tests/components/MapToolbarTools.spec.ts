import { test, expect } from '@playwright/test'

const story = 'map/MapToolbarTools/Default'

test('a wide toolbar holds the credits and tools, zoom stays on the map', async ({
  mount,
  page,
}) => {
  await mount(story, { width: 1000 })
  const toolbar = page.getByRole('group', { name: 'Map tools' })
  const measure = toolbar.locator('.maplibregl-terradraw-measure-render-button')
  const line = toolbar.locator(
    '.maplibregl-terradraw-measure-add-linestring-button',
  )

  await expect(
    toolbar.getByRole('link', { name: '© OpenStreetMap contributors' }),
  ).toBeVisible()
  await expect(measure).toHaveAttribute('data-label', 'Measure')
  await expect(toolbar.locator('.maplibregl-ctrl-geolocate')).toBeVisible()
  await expect(toolbar.locator('.map-download-button')).toBeVisible()
  await expect(toolbar.locator('.maplibregl-ctrl-zoom-in')).toHaveCount(0)
  await expect(page.locator('.maplibregl-ctrl-zoom-in')).toBeVisible()

  await expect(line).toBeHidden()
  await measure.click()
  await expect(line).toBeVisible()
  await measure.click()
  await expect(line).toBeHidden()
})

test('a narrower toolbar collapses the credits to a button', async ({
  mount,
  page,
}) => {
  await mount(story, { width: 760 })
  const toolbar = page.getByRole('group', { name: 'Map tools' })
  const credits = toolbar.getByRole('link', {
    name: '© OpenStreetMap contributors',
  })

  await expect(toolbar.locator('.map-download-button')).toBeVisible()
  await expect(credits).toBeHidden()
  await toolbar.locator('.maplibregl-ctrl-attrib-button').click()
  await expect(credits).toBeVisible()
})

test('the tools move back to the map when the toolbar is narrow', async ({
  mount,
  page,
}) => {
  await mount(story, { width: 1000 })
  const toolbar = page.getByRole('group', { name: 'Map tools' })
  await expect(toolbar.locator('.map-download-button')).toBeVisible()

  await mount(story, { width: 480 })
  const corner = page.locator('.maplibregl-ctrl-top-right')
  await expect(corner.locator('.map-download-button')).toBeVisible()
  await expect(
    corner.locator('.maplibregl-terradraw-measure-add-linestring-button'),
  ).toBeVisible()
  await expect(toolbar.locator('.map-download-button')).toHaveCount(0)
})
