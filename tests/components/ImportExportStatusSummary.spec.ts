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

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`shows readable status icons in the ${colorScheme} theme`, async ({
      mount,
      page,
    }) => {
      await page.emulateMedia({ colorScheme })
      const component = await mount(
        'systemmonitor/ImportExportStatusSummary/StatusIcons',
      )
      await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        colorScheme,
      )

      const labels = [
        'Successful',
        'Partly successful',
        'Failed',
        'Never successful',
        'Suspended',
      ]
      for (const label of labels) {
        const icon = component.getByRole('img', { name: label, exact: true })
        await expect(icon).toBeVisible()
        const { contrast, rgb } = await icon.evaluate(measureContrast)
        // WCAG 1.4.11: 3:1 for graphical objects
        expect(contrast, label).toBeGreaterThanOrEqual(3)

        const [red, green] = rgb
        if (label === 'Successful') expect(green).toBeGreaterThan(red)
        if (label === 'Failed') expect(red).toBeGreaterThan(green)
      }
    })

    test(`shows the result and the age apart in the ${colorScheme} theme`, async ({
      mount,
      page,
    }) => {
      await page.emulateMedia({ colorScheme })
      const component = await mount(
        'systemmonitor/ImportExportStatusSummary/ResultAndAge',
      )
      const color = async (label: string) =>
        (
          await component
            .getByRole('img', { name: label, exact: true })
            .evaluate(measureContrast)
        ).rgb
      const [okRed, okGreen] = await color('Successful')
      expect(okGreen).toBeGreaterThan(okRed)
      const [failedRed, failedGreen] = await color('Failed')
      expect(failedRed).toBeGreaterThan(failedGreen)

      const dates = component.getByTitle('Last successful time')
      await expect(dates.first()).toHaveCSS(
        'background-color',
        'rgb(255, 0, 0)',
      )
      await expect(dates.last()).toHaveCSS(
        'background-color',
        'rgb(208, 245, 169)',
      )
    })
  }
})

/** Color of the element and its contrast with the card it is on. */
function measureContrast(element: Element) {
  const context = document.createElement('canvas').getContext('2d')!
  const toRgb = (color: string) => {
    context.fillStyle = color
    context.fillRect(0, 0, 1, 1)
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
  }
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map((value) => {
      const channel = value / 255
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const card = element.closest('[data-name="ui-card"]')!
  const rgb = toRgb(getComputedStyle(element).color)
  const [dark, light] = [
    luminance(rgb),
    luminance(toRgb(getComputedStyle(card).backgroundColor)),
  ].sort((a, b) => a - b)
  return { contrast: (light + 0.05) / (dark + 0.05), rgb }
}
