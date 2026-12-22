import { expect, test } from '@playwright/test'

test.describe('UiDateInput and UiTimeInput', () => {
  test('steps segments with arrow keys and clears values', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/date-time/UiDateTime/Inputs')
    await expect(component.getByTestId('date')).toHaveText('2026-10-16')
    await expect(component.getByTestId('time')).toHaveText('14:30')

    const daySegment = component
      .locator('[data-slot="date-input-segment"][data-type="day"]')
      .first()
    await daySegment.focus()
    await page.keyboard.press('ArrowUp')
    await expect(component.getByTestId('date')).toHaveText('2026-10-17')

    const hourSegment = component
      .locator('[data-slot="time-input-segment"][data-type="hour"]')
      .first()
    await hourSegment.focus()
    await page.keyboard.press('ArrowUp')
    await expect(component.getByTestId('time')).toHaveText('15:30')

    await component.getByRole('button', { name: 'Clear' }).first().click()
    await expect(component.getByTestId('date')).toHaveText('')

    // Verify locale-driven segment ordering & 12h clock for en-US
    const usGroup = component.locator('[data-slot="date-input"]').nth(1)
    const usTypes = await usGroup
      .locator('[data-slot="date-input-segment"]:not([data-type="literal"])')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-type')))
    expect(usTypes).toEqual([
      'month',
      'day',
      'year',
      'hour',
      'minute',
      'dayPeriod',
    ])
  })

  test('renders native date and time inputs in touch density', async ({
    mount,
  }) => {
    const component = await mount('ui/date-time/UiDateTime/Inputs', {
      density: 'touch',
    })
    await expect(component.locator('input[type="date"]')).toHaveValue(
      '2026-10-16',
    )
    await expect(component.locator('input[type="time"]').first()).toHaveValue(
      '14:30',
    )
  })
})

test.describe('UiDatePicker and UiCalendar', () => {
  test('picks a single date, applies a range preset, and selects in UiCalendar', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/date-time/UiDateTime/Pickers')
    await expect(component.getByTestId('single')).toHaveText('2026-10-16')
    await expect(component.getByTestId('range')).toHaveText(
      '2026-10-10..2026-10-16',
    )

    // Open single date picker and choose October 20
    await component
      .getByRole('button', { name: 'Open calendar' })
      .first()
      .click()
    await page
      .getByRole('dialog', { name: 'Choose date' })
      .locator('[data-slot="calendar-day"][data-value="2026-10-20"]')
      .click()
    await expect(component.getByTestId('single')).toHaveText('2026-10-20')

    // Open range picker and apply the October preset
    await component
      .getByRole('button', { name: 'Open calendar' })
      .nth(1)
      .click()
    await page.getByRole('button', { name: 'October' }).click()
    await expect(component.getByTestId('range')).toHaveText(
      '2026-10-01..2026-10-31',
    )

    // Pick a date directly in the standalone UiCalendar
    await component
      .locator('[data-slot="calendar-day"][data-value="2026-10-22"]')
      .first()
      .click()
    await expect(component.getByTestId('calendar')).toHaveText('2026-10-22')
  })
})

test.describe('UiDateTimePicker', () => {
  test('supports What-if step buttons, time zones, hints, external errors, and loop-free programmatic updates', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/date-time/UiDateTime/DateTimePicker')
    await expect(component.getByTestId('iso')).toHaveText(
      '2026-10-16T12:00:00.000Z',
    )
    await expect(component.getByTestId('updates')).toHaveText('0')
    await expect(component.getByText('Time step: 1 hour')).toBeVisible()
    await expect(
      component.getByText('Valid range: 2026-10-10 to 2026-10-20'),
    ).toBeVisible()

    // Step forward 1 hour using the #append slot button
    await component.getByRole('button', { name: 'Step forward 1 hour' }).click()
    await expect(component.getByTestId('iso')).toHaveText(
      '2026-10-16T13:00:00.000Z',
    )

    // In Europe/Amsterdam (CEST, UTC+2 in mid-October) the hour shows 15,
    // the instant stays the same
    await component.getByRole('button', { name: 'Europe/Amsterdam' }).click()
    const hourSegment = component.locator(
      '[data-slot="date-input-segment"][data-type="hour"]',
    )
    await expect(hourSegment).toHaveValue('15')
    await expect(component.getByTestId('iso')).toHaveText(
      '2026-10-16T13:00:00.000Z',
    )

    // Programmatic update must not trigger an emit loop
    const updatesBefore = await component.getByTestId('updates').textContent()
    await component.getByRole('button', { name: 'Set programmatic' }).click()
    await expect(component.getByTestId('iso')).toHaveText(
      '2026-10-18T06:00:00.000Z',
    )
    await expect(component.getByTestId('updates')).toHaveText(
      updatesBefore ?? '0',
    )

    // Toggle external error (e.g. from JSON Forms)
    await component.getByRole('button', { name: 'Toggle error' }).click()
    await expect(
      component.getByText('Must align with cardinal time step'),
    ).toBeVisible()

    // Pick a date in the calendar popover and verify time is preserved
    await component.getByRole('button', { name: 'UTC' }).click()
    await component.getByRole('button', { name: 'Open calendar' }).click()
    await page
      .locator('[data-slot="calendar-day"][data-value="2026-10-19"]')
      .click()
    await expect(component.getByTestId('iso')).toHaveText(
      '2026-10-19T06:00:00.000Z',
    )
  })

  test('renders native datetime-local input in touch density', async ({
    mount,
  }) => {
    const component = await mount('ui/date-time/UiDateTime/DateTimePicker', {
      density: 'touch',
    })
    await expect(component.locator('input[type="datetime-local"]')).toHaveValue(
      '2026-10-16T12:00',
    )
    await expect(
      component.getByText('UTC', { exact: true }).first(),
    ).toBeVisible()
    await expect(component.getByRole('button', { name: 'Clear' })).toBeVisible()
  })
})

test.describe('UiDateTimeRangePicker', () => {
  test('edits start/end date-times, applies presets, and clears', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/date-time/UiDateTime/DateTimeRangePicker')
    await expect(component.getByTestId('dt-range')).toHaveText(
      '2026-10-14T06:00:00.000Z..2026-10-16T18:00:00.000Z',
    )

    // Open range popover and pick a new date range preserving start/end times
    await component.getByRole('button', { name: 'Open calendar' }).click()
    await page
      .locator('[data-slot="calendar-day"][data-value="2026-10-12"]')
      .click()
    await page
      .locator('[data-slot="calendar-day"][data-value="2026-10-18"]')
      .click()
    await expect(component.getByTestId('dt-range')).toHaveText(
      '2026-10-12T06:00:00.000Z..2026-10-18T18:00:00.000Z',
    )

    // Apply preset
    await page.getByRole('button', { name: 'Last 24 hours' }).click()
    await expect(component.getByTestId('dt-range')).toHaveText(
      '2026-10-15T18:00:00.000Z..2026-10-16T18:00:00.000Z',
    )

    // Clear range
    await component.getByRole('button', { name: 'Clear' }).click()
    await expect(component.getByTestId('dt-range')).toHaveText('')
  })

  test('says when the shown range is not valid and keeps the last one', async ({
    mount,
  }) => {
    const component = await mount(
      'ui/date-time/UiDateTime/DateTimeRangePicker',
      { density: 'touch' },
    )
    const range = component.getByTestId('dt-range')
    const initial = await range.innerText()
    const end = component.locator('input[type="datetime-local"]').nth(1)

    await end.fill('2026-10-13T06:00')
    await expect(
      component.getByText('The end must be after the start'),
    ).toBeVisible()
    await expect(range).toHaveText(initial)

    await end.fill('')
    await expect(component.getByText('Enter a start and an end')).toBeVisible()

    await end.fill('2026-10-15T06:00')
    await expect(range).toHaveText(
      '2026-10-14T06:00:00.000Z..2026-10-15T06:00:00.000Z',
    )
    await expect(component.getByText('Enter a start and an end')).toHaveCount(0)
  })

  test('renders native datetime-local inputs in touch density', async ({
    mount,
  }) => {
    const component = await mount(
      'ui/date-time/UiDateTime/DateTimeRangePicker',
      { density: 'touch' },
    )
    const inputs = component.locator('input[type="datetime-local"]')
    await expect(inputs).toHaveCount(2)
    await expect(inputs.nth(0)).toHaveValue('2026-10-14T06:00')
    await expect(inputs.nth(1)).toHaveValue('2026-10-16T18:00')
  })
})

test.describe('UiPeriodPicker', () => {
  test('selects month, year, and day ranges with pointer and keyboard', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/date-time/UiDateTime/PeriodPicker')
    await expect(component.getByTestId('period')).toHaveText(
      '2026-03-01..2026-05-31',
    )

    // Verify month grid uses valid ARIA grid -> row -> gridcell structure
    const grid = component.getByRole('grid')
    await expect(grid.getByRole('row')).toHaveCount(5)
    await expect(grid.getByRole('columnheader')).toHaveText('2026')
    await expect(grid.getByRole('gridcell')).toHaveCount(12)

    // Pick Feb -> Apr in month grid
    await component.getByRole('button', { name: 'Feb' }).click()
    await component.getByRole('button', { name: 'Apr' }).click()
    await expect(component.getByTestId('period')).toHaveText(
      '2026-02-01..2026-04-30',
    )

    // Keyboard navigation in year grid
    await component.getByRole('button', { name: 'year', exact: true }).click()
    const y2026 = component.getByRole('button', { name: '2026' })
    await y2026.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('period')).toHaveText(
      '2026-01-01..2027-12-31',
    )

    // Switch to day unit (delegates to UiCalendar range mode)
    await component.getByRole('button', { name: 'day', exact: true }).click()
    await component
      .locator('[data-slot="calendar-day"][data-value="2026-10-12"]')
      .click()
    await component
      .locator('[data-slot="calendar-day"][data-value="2026-10-15"]')
      .click()
    await expect(component.getByTestId('period')).toHaveText(
      '2026-10-12..2026-10-15',
    )

    // Endpoints should have full brand color while in-between days have lighter highlight
    const startDay = component.locator(
      '[data-slot="calendar-day"][data-value="2026-10-12"]',
    )
    const middleDay = component.locator(
      '[data-slot="calendar-day"][data-value="2026-10-13"]',
    )
    const endDay = component.locator(
      '[data-slot="calendar-day"][data-value="2026-10-15"]',
    )
    await expect(startDay).toHaveAttribute('data-range-start', '')
    await expect(middleDay).toHaveAttribute('data-range-middle', '')
    await expect(endDay).toHaveAttribute('data-range-end', '')
    await expect
      .poll(async () => {
        const [startBg, middleBg, endBg] = await Promise.all([
          startDay.evaluate((el) => getComputedStyle(el).backgroundColor),
          middleDay.evaluate((el) => getComputedStyle(el).backgroundColor),
          endDay.evaluate((el) => getComputedStyle(el).backgroundColor),
        ])
        return (
          startBg === endBg &&
          middleBg !== startBg &&
          middleBg !== 'rgba(0, 0, 0, 0)'
        )
      })
      .toBe(true)
  })
})
