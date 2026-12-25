import { expect, type Page } from '@playwright/test'

/**
 * Checks the title of the map legend, and that the values are labels of its
 * bar, in this order. The first and last value are the lowest and highest of
 * the scale. The bar may show more values in between.
 */
export async function expectLegend(
  page: Page,
  values: string[],
  title: string,
) {
  const legend = page.getByRole('figure', { name: 'Map legend' })
  await expect(legend).toContainText(title)
  const labels = legend.getByRole('img').locator('text')
  const exact = (value: string) =>
    new RegExp(`^\\s*${value.replace('.', '\\.')}\\s*$`)
  await expect(labels).toContainText(values.map(exact))
  await expect(labels.first()).toHaveText(exact(values[0]))
  await expect(labels.last()).toHaveText(exact(values.at(-1)!))
}
