import { expect, type Page } from '@playwright/test'

/**
 * Checks the title of the map legend and its unit, which is in the brackets of
 * `title`, and that the values are labels of its bar, in this order. The first and last value are the lowest and highest of
 * the scale. The bar may show more values in between.
 */
export async function expectLegend(
  page: Page,
  values: string[],
  title: string,
) {
  const legend = page.getByRole('figure', { name: 'Map legend' })
  const [, name, unit] = /^(.*?)(?: \[(.*)\])?$/.exec(title) ?? []
  await expect(legend).toContainText(name)
  // The unit ends the first line; a title without that line has it in brackets
  if (unit) {
    const inText = unit.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
    await expect(legend).toContainText(new RegExp(`(· |\\[)${inText}`))
  }
  const labels = legend.getByRole('img').locator('text')
  const exact = (value: string) =>
    new RegExp(`^\\s*${value.replace('.', '\\.')}\\s*$`)
  await expect(labels).toContainText(values.map(exact))
  await expect(labels.first()).toHaveText(exact(values[0]))
  await expect(labels.last()).toHaveText(exact(values.at(-1)!))
}
