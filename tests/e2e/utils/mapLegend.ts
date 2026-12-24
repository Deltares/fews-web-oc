import { expect, type Page } from '@playwright/test'

/**
 * Checks the title of the map legend, and that the values are labels of its
 * bar, in this order. The bar may show more values than these.
 */
export async function expectLegend(
  page: Page,
  values: string[],
  title: string,
) {
  const legend = page.getByRole('group', { name: 'Map legend' })
  await expect(legend).toContainText(title)
  await expect(legend.getByRole('img').locator('text')).toContainText(
    values.map((value) => new RegExp(`^\\s*${value.replace('.', '\\.')}\\s*$`)),
  )
}
