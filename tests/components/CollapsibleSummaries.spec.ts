import { test, expect, type Locator } from '@playwright/test'

async function expectDisclosure(
  component: Locator,
  name: string | RegExp,
  detail: string,
) {
  const trigger = component.getByRole('button', { name, exact: true })

  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(component.getByText(detail)).toHaveCount(0)

  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  const panelId = await trigger.getAttribute('aria-controls')
  expect(panelId).toBeTruthy()
  await expect(component.locator(`[id="${panelId}"]`)).toContainText(detail)

  await trigger.press('Enter')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(component.getByText(detail)).toHaveCount(0)
  await expect(trigger).toBeFocused()

  await trigger.press('Space')
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
}

test.describe('TaskRunSummary', () => {
  test('expands and collapses from its disclosure button', async ({
    mount,
  }) => {
    const component = await mount('tasks/TaskRunSummary/Collapsed')
    await expectDisclosure(component, 'Forecast workflow', 'Task run ID')
  })

  test('toggles when the card is clicked', async ({ mount }) => {
    const component = await mount('tasks/TaskRunSummary/Collapsed')
    const trigger = component.getByRole('button', {
      name: 'Forecast workflow',
      exact: true,
    })

    await component.getByText('Morning forecast').click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')

    await component.getByText('Task run ID').click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  test('following a task does not expand it', async ({ mount }) => {
    const component = await mount('tasks/TaskRunSummary/Collapsed')
    await component
      .getByRole('button', { name: /^Not showing notification/ })
      .click()
    await expect(
      component.getByRole('button', { name: /^Showing notification/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(
      component.getByRole('button', { name: 'Forecast workflow', exact: true }),
    ).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('ForecastSummary', () => {
  test('expands and collapses from its disclosure button', async ({
    mount,
  }) => {
    const component = await mount('compare/ForecastSummary/Collapsed')
    await expectDisclosure(
      component,
      /^Details: Forecast workflow, T0 /,
      'Task run ID',
    )
  })

  test('selects the forecast, not expands it, when the card is clicked', async ({
    mount,
  }) => {
    const component = await mount('compare/ForecastSummary/Collapsed')
    const checkbox = component.getByRole('checkbox', {
      name: 'Visualize in charts',
    })

    await expect(checkbox).not.toBeChecked()
    await component.getByText('Forecast workflow').click()
    await expect(checkbox).toBeChecked()
    await expect(
      component.getByRole('button', { name: /^Details: Forecast workflow/ }),
    ).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('TaskRunItem', () => {
  test('expands and collapses from its disclosure button', async ({
    mount,
  }) => {
    const component = await mount('logdisplay/TaskRunItem/Collapsed')
    await expectDisclosure(component, 'Forecast workflow', 'FSS ID')
  })

  test('toggles when the header is clicked', async ({ mount }) => {
    const component = await mount('logdisplay/TaskRunItem/Collapsed')
    const trigger = component.getByRole('button', {
      name: 'Forecast workflow',
      exact: true,
    })

    await component.getByText('Forecast workflow').click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(component.getByText('FSS ID')).toBeVisible()

    await component.getByText('Forecast workflow').click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })
})
