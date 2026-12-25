import { expect, test } from '@playwright/test'

test.describe('analysis components update nested props immutably', () => {
  test('collection deletion emits a replacement collection list', async ({
    mount,
    page,
  }) => {
    const component = await mount('analysis/AnalysisPropUpdates/Collections')
    await component
      .getByRole('combobox', { name: 'Collection' })
      .press('ArrowDown')

    await page.getByRole('option', { name: 'Second' }).click()
    const deleteButton = component.getByRole('button', {
      name: 'Delete Collection Second',
    })
    await expect(deleteButton).toBeVisible()
    await deleteButton.click()
    const confirm = page.getByRole('button', { name: 'Delete', exact: true })
    await expect(confirm).toHaveCSS('background-color', 'rgb(176, 0, 32)')
    await confirm.click()

    await expect(component.getByTestId('prop-value')).toHaveText('First')
  })

  test('line style selection emits a replacement item', async ({
    mount,
    page,
  }) => {
    const component = await mount('analysis/AnalysisPropUpdates/LineStyle')
    await component
      .getByRole('combobox', { name: 'Line Style' })
      .press('ArrowDown')
    await page.getByRole('option', { name: 'Dashed' }).click()

    await expect(component.getByTestId('prop-value')).toHaveText('dashed;thick')
  })

  test('chart card title edit emits a replacement chart', async ({ mount }) => {
    const component = await mount('analysis/AnalysisPropUpdates/ChartCard')
    await component.getByRole('button', { name: 'Original title' }).click()

    const titleInput = component.getByRole('textbox', { name: 'Title' })
    await titleInput.fill('Updated card title')
    await titleInput.press('Enter')

    await expect(component.getByTestId('prop-value')).toHaveText(
      'Updated card title',
    )
  })

  test('chart editor title edit emits a replacement chart', async ({
    mount,
    page,
  }) => {
    const component = await mount('analysis/AnalysisPropUpdates/ChartEdit')
    await page.getByRole('button', { name: 'Original title' }).click()

    const titleInput = page.getByRole('textbox', { name: 'Title' })
    await titleInput.fill('Updated editor title')
    await titleInput.press('Enter')

    await expect(component.getByTestId('prop-value')).toHaveText(
      'Updated editor title',
    )
  })
})

test('agent updates the line style and preserves its suffix', async ({
  mount,
}) => {
  const component = await mount('analysis/AnalysisPropUpdates/AgentLineStyle')
  await component
    .getByRole('button', { name: 'Set line style as agent' })
    .click()
  await expect(component.getByTestId('prop-value')).toHaveText('dotted;thick')
})

test('chart actions open from the keyboard and dismiss with Escape', async ({
  mount,
  page,
}) => {
  const component = await mount('analysis/AnalysisPropUpdates/ChartCard')
  const trigger = component.getByRole('button', { name: 'Chart actions' })
  await trigger.press('Enter')
  await expect(page.getByRole('menuitem')).toHaveText([
    'Edit',
    'Download',
    'Copy image',
    'Save as PNG',
    'Remove',
  ])
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})

test('a chart with one action has a button and no menu', async ({ mount }) => {
  const component = await mount('analysis/AnalysisPropUpdates/ProductCard')
  await expect(component.getByRole('button', { name: 'Remove' })).toBeVisible()
  await expect(
    component.getByRole('button', { name: 'Chart actions' }),
  ).toHaveCount(0)
})

test('choosing a marker closes the picker and keeps the editor open', async ({
  mount,
  page,
}) => {
  await mount('analysis/AnalysisPropUpdates/ChartEdit')
  const marker = page.getByRole('button', { name: 'Marker style' })
  await marker.click()
  const circle = page.getByRole('button', { name: 'Circle', exact: true })
  await circle.click()
  await expect(circle).toBeHidden()
  await expect(marker).toBeVisible()
  await marker.click()
  await expect(circle).toHaveAttribute('aria-pressed', 'true')
})
