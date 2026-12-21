import { test, expect } from '@playwright/test'

test.describe('ImportExportStatusSummary runtime behavior', () => {
  test('emits trimmed taskRunId when the configured log panel supports system logs', async ({
    mount,
  }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/LogsEnabled',
    )

    await expect(component.getByLabel('Open logs for task run')).toBeVisible()
    await component.getByLabel('Open logs for task run').click()

    await expect(component.getByTestId('emitted-task-run')).toHaveText(
      'task-run-1',
    )
  })

  test('does not render the log link when only manual logs are configured', async ({
    mount,
  }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/ManualOnlyLogs',
    )

    await expect(component.getByLabel('Open logs for task run')).toHaveCount(0)
  })

  test('does not render the log link when the panel is disabled', async ({
    mount,
  }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/LogsDisabled',
    )

    await expect(component.getByLabel('Open logs for task run')).toHaveCount(0)
  })

  test('hides optional backend fields when values are not populated', async ({
    mount,
  }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/OptionalFieldsMissing',
    )

    await expect(component.getByText('Task run ID')).toHaveCount(0)
    await expect(component.getByText('Workflow ID')).toHaveCount(0)
    await expect(component.getByText('Workflow name')).toHaveCount(0)
    await expect(component.getByText('Status')).toHaveCount(0)
  })

  test('expands and collapses from its disclosure button', async ({
    mount,
  }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/Collapsed',
    )
    const trigger = component.getByRole('button', { name: 'Feed Name 1' })

    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(component.getByText('Directory')).toHaveCount(0)

    await trigger.click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(component.getByText('Directory')).toBeVisible()
    const panelId = await trigger.getAttribute('aria-controls')
    expect(panelId).toBeTruthy()
    await expect(component.locator(`[id="${panelId}"]`)).toContainText(
      'Directory',
    )

    await trigger.press('Enter')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(component.getByText('Directory')).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('toggles when the card is clicked', async ({ mount }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/Collapsed',
    )
    const trigger = component.getByRole('button', { name: 'Feed Name 1' })

    await component.getByText('feed-1').click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')

    await component.getByText('Directory').click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  test('keeps the row inside its card and the date readable', async ({
    mount,
  }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/Collapsed',
    )
    const card = component.locator('[data-name="ui-card"]')
    await card.evaluate((element) => (element.style.width = '340px'))
    const cardBox = (await card.boundingBox())!
    const button = component.getByRole('button', { name: 'Feed Name 1' })
    const buttonBox = (await button.boundingBox())!
    expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(
      cardBox.x + cardBox.width,
    )

    const date = component.getByTitle('Last successful time')
    await expect(date).toBeVisible()
    expect(await date.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )
  })

  test('shows a status icon in the color provided by the backend', async ({
    mount,
  }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/StatusIcons',
    )

    const expected = [
      ['Successful', 'rgb(208, 233, 198)'],
      ['Partly successful', 'rgb(242, 222, 222)'],
      ['Failed', 'rgb(255, 0, 0)'],
      ['Never successful', 'rgb(255, 255, 255)'],
      ['Suspended', 'rgb(208, 233, 198)'],
    ]
    for (const [label, color] of expected) {
      await expect(
        component.getByRole('img', { name: label, exact: true }),
      ).toHaveCSS('color', color)
    }
  })
})
