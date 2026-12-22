import { test, expect } from '@playwright/test'

test('looks like the cards of the other panels, with the strip at the edge', async ({
  mount,
}) => {
  const component = await mount('thresholds/ThresholdSummary/Items')
  const [item, selected] = await component.getByRole('button').all()
  await expect(item).toHaveAttribute('aria-pressed', 'false')
  await expect(item).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(item).toHaveCSS('padding', '0px')
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await expect(selected).not.toHaveCSS('background-color', 'rgb(255, 255, 255)')

  const gaps = await item.evaluate((element) => {
    const card = element.getBoundingClientRect()
    const strip = element
      .querySelector('.threshold_field__border')!
      .getBoundingClientRect()
    const border = element.clientLeft
    return [
      strip.left - card.left - border,
      strip.top - card.top - border,
      card.bottom - strip.bottom - border,
    ]
  })
  for (const gap of gaps) expect(Math.abs(gap)).toBeLessThan(0.5)
})
