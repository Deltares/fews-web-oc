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

  test('shows the failed count first and lines up the dates', async ({
    mount,
  }) => {
    const component = await mount(
      'systemmonitor/ImportExportStatusSummary/Rows',
    )
    const dates = component.getByTitle('Last successful time')
    const counts = component.getByTitle('Files failed')
    await expect(dates).toHaveCount(4)
    await expect(counts).toHaveText(['3', '128'])

    const x = await dates.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().x),
    )
    expect(new Set(x).size).toBe(1)
    const count = (await counts.last().boundingBox())!
    expect(count.x + count.width).toBeLessThan(x[0])

    await expect(dates.first()).toHaveCSS('background-color', 'rgb(255, 0, 0)')
    await expect(component.getByText('Suspended')).toHaveCount(1)
    await expect(component.getByText('Import', { exact: true })).toHaveCount(3)
  })

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`moves the failed count down to the details with ${reducedMotion} motion`, async ({
      mount,
      page,
    }) => {
      await page.emulateMedia({ reducedMotion })
      const component = await mount(
        'systemmonitor/ImportExportStatusSummary/Collapsed',
      )
      const collapsed = component.getByTitle('Files failed')
      const from = (await collapsed.boundingBox())!
      // Hold the animation at its start
      await page.evaluate(() => {
        const animate = Element.prototype.animate
        Element.prototype.animate = function (...args) {
          const animation = animate.apply(this, args)
          animation.pause()
          return animation
        }
      })
      await component.getByRole('button', { name: 'Feed Name 1' }).click()
      await expect(collapsed).toBeHidden()

      const label = component.getByText('Files failed', { exact: true })
      const chip = label.locator('..').locator('[data-name="ui-chip"]')
      const labelBox = (await label.boundingBox())!
      const isAtStart = async () =>
        Math.abs((await chip.boundingBox())!.y - from.y) < 1
      await expect.poll(isAtStart).toBe(reducedMotion === 'no-preference')

      await chip.evaluate((element) =>
        element.parentElement!.getAnimations().forEach((a) => a.finish()),
      )
      const to = (await chip.boundingBox())!
      expect(Math.abs(to.x - from.x)).toBeLessThan(1)
      expect(to.y).toBeGreaterThan(from.y)
      expect(to.x + to.width).toBeLessThan(labelBox.x)

      const successful = (await component
        .getByText('Files successful')
        .boundingBox())!
      expect(labelBox.x).toBeLessThan(successful.x)
    })
  }
})
