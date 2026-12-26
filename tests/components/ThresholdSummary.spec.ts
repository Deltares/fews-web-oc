import { test, expect } from '@playwright/test'

test('looks like the cards of the other panels and names each level', async ({
  mount,
}) => {
  const component = await mount('thresholds/ThresholdSummary/Items')
  const [item, selected] = await component.getByRole('button').all()
  await expect(item).toHaveAttribute('aria-pressed', 'false')
  await expect(item).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(item).toHaveCSS('padding', '0px')
  await expect(item).toHaveAccessibleName(
    /Warning Borgharen max 44\.1.*Water level · \+1 parameter/,
  )
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await expect(selected).not.toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(selected).toHaveAccessibleName(/Warning.*Watch/)

  // The rows stay as high as they were
  const height = await item.evaluate((element) => element.offsetHeight)
  expect(height).toBeLessThanOrEqual(54)
})
