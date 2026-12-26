import { expect, test } from '@playwright/test'

const data = async (component: import('@playwright/test').Locator) =>
  JSON.parse((await component.getByTestId('data').textContent()) ?? '{}')

test('renders nested layouts, groups and objects with their depth', async ({
  mount,
}) => {
  const component = await mount('ui/jsonforms/JsonForms/Nested')

  await expect(component.getByRole('textbox', { name: 'Name' })).toHaveValue(
    'Run 1',
  )
  const settings = component.getByRole('group', { name: 'Settings' })
  await expect(settings).toHaveAttribute('data-depth', '1')
  await expect(
    settings.getByRole('heading', { name: 'Settings', level: 3 }),
  ).toBeVisible()

  const bounds = settings.getByRole('group', { name: 'Bounds' })
  await expect(bounds).toHaveAttribute('data-depth', '2')
  await expect(
    bounds.getByRole('heading', { name: 'Bounds', level: 4 }),
  ).toBeVisible()
  await expect(bounds.getByRole('textbox', { name: 'Lower' })).toBeVisible()
  await expect(bounds.getByRole('textbox', { name: 'Upper' })).toBeVisible()

  // A nested object is a group at the next depth; its scopes resolve to
  // paths inside the object
  const reservoir = settings.getByRole('group', { name: 'Reservoir' })
  await expect(reservoir).toHaveAttribute('data-depth', '2')
  const release = reservoir.getByRole('textbox', { name: 'Release' })
  await release.fill('3')
  await release.blur()
  await expect
    .poll(async () => (await data(component)).reservoir)
    .toEqual({ level: 6, release: 3 })

  await expect(
    component.getByText('Unsupported elements show a notice:'),
  ).toBeVisible()
  await expect(
    component.getByText('This field cannot be shown: Chart'),
  ).toBeVisible()
})

test('shows errors of nested paths on their control', async ({ mount }) => {
  const component = await mount('ui/jsonforms/JsonForms/Nested')
  const level = component.getByRole('textbox', { name: 'Level' })
  await expect(level).toHaveAttribute('aria-invalid', 'true')
  await expect(level).toHaveAccessibleDescription(
    '"Level" must be less than or equal to 5',
  )
  await level.fill('4')
  await level.blur()
  await expect(level).not.toHaveAttribute('aria-invalid', 'true')
})

test('a rule that disables a group disables all of its controls', async ({
  mount,
}) => {
  const component = await mount('ui/jsonforms/JsonForms/Nested')
  const lower = component.getByRole('textbox', { name: 'Lower' })
  const level = component.getByRole('textbox', { name: 'Level' })
  await expect(lower).toBeEnabled()
  await component.getByRole('checkbox', { name: 'Lock settings' }).click()
  await expect(lower).toBeDisabled()
  await expect(level).toBeDisabled()
  await expect(component.getByRole('textbox', { name: 'Name' })).toBeEnabled()
})

test('categories are tabs with rules and an error indicator', async ({
  mount,
}) => {
  const component = await mount('ui/jsonforms/JsonForms/Nested')
  const tabs = component.getByRole('tablist', { name: 'Sections' })
  await expect(tabs.getByRole('tab')).toHaveCount(2)
  await expect(tabs.getByRole('tab', { name: 'General' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  // Limit 20 exceeds its maximum
  await expect(
    tabs.getByRole('tab', { name: 'Limits has errors' }),
  ).toBeVisible()
  await expect(component.getByRole('combobox', { name: 'Mode' })).toBeVisible()

  await tabs.getByRole('tab', { name: /Limits/ }).click()
  const limit = component.getByRole('textbox', { name: 'Limit' })
  await expect(limit).toHaveAttribute('aria-invalid', 'true')
  await limit.fill('5')
  await limit.blur()
  await expect(tabs.getByRole('tab', { name: 'Limits' })).toBeVisible()

  // A SHOW rule on a category
  await component.getByRole('checkbox', { name: 'Show advanced' }).click()
  await expect(tabs.getByRole('tab')).toHaveCount(3)
  await tabs.getByRole('tab', { name: 'Advanced' }).click()
  await expect(component.getByRole('textbox', { name: 'Notes' })).toBeVisible()
})

test('categories are steps with the stepper variant', async ({ mount }) => {
  const component = await mount('ui/jsonforms/JsonForms/Nested', {
    variant: 'stepper',
  })
  const steps = component.getByRole('list', { name: 'Sections' })
  await expect(
    steps.getByRole('button', { name: '1. General' }),
  ).toHaveAttribute('aria-current', 'step')
  await expect(component.getByText('Step 1 of 2')).toBeVisible()
  await expect(
    component.getByRole('button', { name: 'Previous', exact: true }),
  ).toBeDisabled()
  await component.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(component.getByText('Step 2 of 2')).toBeVisible()
  await expect(component.getByRole('textbox', { name: 'Limit' })).toBeVisible()
  await expect(
    steps.getByRole('button', { name: '2. Limits has errors' }),
  ).toHaveAttribute('aria-current', 'step')
})

test('a horizontal layout stacks in a narrow container', async ({ mount }) => {
  const wide = await mount('ui/jsonforms/JsonForms/Nested', { width: '640px' })
  const lowerBox = await wide
    .getByRole('textbox', { name: 'Lower' })
    .boundingBox()
  const upperBox = await wide
    .getByRole('textbox', { name: 'Upper' })
    .boundingBox()
  expect(Math.abs(lowerBox!.y - upperBox!.y)).toBeLessThan(2)
  expect(upperBox!.x).toBeGreaterThan(lowerBox!.x)

  const narrow = await mount('ui/jsonforms/JsonForms/Nested', {
    width: '320px',
  })
  const lowerNarrow = await narrow
    .getByRole('textbox', { name: 'Lower' })
    .boundingBox()
  const upperNarrow = await narrow
    .getByRole('textbox', { name: 'Upper' })
    .boundingBox()
  expect(upperNarrow!.y).toBeGreaterThan(lowerNarrow!.y + lowerNarrow!.height)
})

test('renders a generated What-if form and steps the date-time', async ({
  mount,
}) => {
  const component = await mount('ui/jsonforms/JsonForms/WhatIf')

  await expect(component.getByRole('textbox', { name: 'Name*' })).toHaveValue(
    'run',
  )
  await expect(
    component.getByRole('combobox', { name: 'Scenario*' }),
  ).toBeVisible()
  await expect(
    component.getByRole('checkbox', { name: 'Dry run*' }),
  ).toBeVisible()
  await expect(component.getByText('Time step: 6 hours')).toBeVisible()
  await expect(component.getByText(/Earliest valid time:/)).toBeVisible()
  await expect(component.getByText(/Latest valid time:/)).toBeVisible()
  expect((await data(component)).start).toBe('2024-03-01T00:00:00.000Z')

  const previous = component.getByRole('button', { name: 'Previous time step' })
  const next = component.getByRole('button', { name: 'Next time step' })
  await expect(previous).toBeDisabled()
  await next.click()
  await expect
    .poll(async () => (await data(component)).start)
    .toBe('2024-03-01T06:00:00.000Z')
  await expect(previous).toBeEnabled()
  for (let i = 0; i < 3; i++) await next.click()
  await expect
    .poll(async () => (await data(component)).start)
    .toBe('2024-03-02T00:00:00.000Z')
  await expect(next).toBeDisabled()
})

test('number fields keep typed decimals (#888) and show range errors', async ({
  mount,
}) => {
  const component = await mount('ui/jsonforms/JsonForms/WhatIf')
  const factor = component.getByRole('textbox', { name: 'Factor*' })
  await expect(factor).toHaveAccessibleDescription('Min: 0, Max: 1')
  await factor.fill('')
  await factor.pressSequentially('0.0')
  await expect(factor).toHaveValue('0.0')
  await factor.pressSequentially('1')
  await expect(factor).toHaveValue('0.01')
  await expect.poll(async () => (await data(component)).factor).toBe(0.01)

  // Plain digits, no thousands separator
  const period = component.getByRole('textbox', {
    name: 'Simulation period [seconds]',
  })
  await expect(period).toHaveValue('86400')
  await period.fill('172800')
  await period.blur()
  await expect(period).toHaveValue('172800')
  await expect.poll(async () => (await data(component)).period).toBe(172800)

  const members = component.getByRole('textbox', { name: 'Members*' })
  await members.fill('')
  await members.blur()
  await expect(members).toHaveAttribute('aria-invalid', 'true')
  await expect(members).toHaveAccessibleDescription(
    /Min: 1, Max: 50.*"Members" is a required property/,
  )
})

test('edits arrays, multi-select enums, dates and times', async ({
  mount,
  page,
}) => {
  const component = await mount('ui/jsonforms/JsonForms/Arrays')

  const levels = component.getByRole('group', { name: 'Levels' })
  await expect(levels.getByRole('textbox', { name: 'Levels 1' })).toHaveValue(
    '1.5',
  )
  await levels.getByRole('button', { name: 'Add Levels' }).click()
  await expect.poll(async () => (await data(component)).levels).toHaveLength(2)
  await levels.getByRole('button', { name: 'Remove item 1' }).click()
  await expect.poll(async () => (await data(component)).levels).toHaveLength(1)

  const stations = component.getByRole('group', { name: 'Stations' })
  await expect(stations.getByText('No items')).toBeVisible()
  await stations.getByRole('button', { name: 'Add Stations' }).click()
  await stations.getByRole('textbox', { name: 'Station id' }).fill('DELFT')
  await expect
    .poll(async () => (await data(component)).stations)
    .toEqual([{ id: 'DELFT' }])

  await expect(component.getByRole('combobox', { name: 'Tags' })).toContainText(
    'rain',
  )
  const at = component.getByRole('group', { name: 'At' })
  await at.getByRole('spinbutton', { name: 'hour' }).click()
  await page.keyboard.type('0830')
  await expect.poll(async () => (await data(component)).at).toBe('08:30:00')
  await expect(
    component.getByRole('group', { name: 'Day' }).getByRole('spinbutton', {
      name: 'year',
    }),
  ).toHaveValue('2024')
  await expect(
    component.getByRole('textbox', { name: 'Remarks' }),
  ).toBeVisible()
})

test('initial blank and non-number text stay empty, show errors and keep the data', async ({
  mount,
}) => {
  const component = await mount('ui/jsonforms/JsonForms/NumberValues')

  const hex = component.getByRole('textbox', { name: 'Hex*' })
  await expect(hex).toHaveValue('')
  await expect(hex).toHaveAttribute('aria-invalid', 'true')
  await expect(hex).toHaveAccessibleDescription(
    '"Hex" must be a number, "0x10" is not',
  )

  const blankRequired = component.getByRole('textbox', {
    name: 'Blank required*',
  })
  await expect(blankRequired).toHaveValue('')
  await expect(blankRequired).toHaveAttribute('aria-invalid', 'true')
  await expect(blankRequired).toHaveAccessibleDescription(
    '"Blank required" is a required property',
  )

  const blankOptional = component.getByRole('textbox', {
    name: 'Blank optional',
  })
  await expect(blankOptional).toHaveValue('')
  await expect(blankOptional).not.toHaveAttribute('aria-invalid', 'true')

  const zero = component.getByRole('textbox', { name: 'Zero*' })
  await expect(zero).toHaveValue('0')
  await expect(zero).not.toHaveAttribute('aria-invalid', 'true')

  const negative = component.getByRole('textbox', { name: 'Negative*' })
  await expect(negative).toHaveValue('-2.5')
  await expect(negative).not.toHaveAttribute('aria-invalid', 'true')

  const numericText = component.getByRole('textbox', { name: 'Numeric text*' })
  await expect(numericText).toHaveValue('12.5')
  await expect(numericText).not.toHaveAttribute('aria-invalid', 'true')

  const nonInteger = component.getByRole('textbox', { name: 'Non-integer' })
  await expect(nonInteger).toHaveValue('11.5')
  await expect(nonInteger).toHaveAttribute('aria-invalid', 'true')
  await expect(nonInteger).toHaveAccessibleDescription(
    /"Non-integer" must be an integer.*"Non-integer" must be less than or equal to 10/,
  )

  // Opening the scenario does not change its data by itself
  expect(await data(component)).toEqual({
    hex: '0x10',
    blankRequired: '   ',
    blankOptional: '   ',
    zero: 0,
    negative: '-2.5',
    numericText: ' 12.5 ',
    nonInteger: 11.5,
  })

  // Focusing and leaving an empty invalid field does not change it either
  await hex.focus()
  await hex.blur()
  expect((await data(component)).hex).toBe('0x10')

  // Correcting the value updates the data and clears the error
  await hex.fill('25')
  await hex.blur()
  await expect(hex).not.toHaveAttribute('aria-invalid', 'true')
  await expect.poll(async () => (await data(component)).hex).toBe(25)
})

for (const locale of ['en-GB', 'de']) {
  test(`typed numbers are stored exactly, in ${locale}`, async ({ mount }) => {
    const component = await mount('ui/jsonforms/JsonForms/ExactNumbers', {
      locale,
    })
    const text = (number: string) =>
      locale === 'de' ? number.replace('.', ',') : number
    const field = (name: string) => component.getByRole('textbox', { name })
    const stored = {
      factor: 0.5,
      offset: 1,
      grid: 1.5,
      long: 1.23456789012345,
      tiny: 1e-7,
    }

    // A visit changes nothing
    await expect(field('Factor')).toHaveValue(text('0.5'))
    await expect(field('Long')).toHaveValue(text('1.23456789012345'))
    await expect(field('Tiny')).toHaveValue(text('0.0000001'))
    for (const name of ['Factor', 'Offset', 'Grid', 'Long', 'Tiny']) {
      await field(name).focus()
      await field(name).press('Enter')
      await field(name).blur()
    }
    expect(await data(component)).toEqual(stored)

    for (const [name, number] of [
      ['Factor', '0.7'],
      ['Factor', '0.3'],
      ['Factor', '0.01'],
      // Steps count from the minimum 0.25
      ['Offset', '12.5'],
      ['Long', '1.23456789012345'],
      ['Long', '0.0000001'],
    ]) {
      const input = field(name)
      for (const leave of [() => input.press('Enter'), () => input.blur()]) {
        await input.fill('')
        await input.pressSequentially(text(number))
        await leave()
        await expect(input).toHaveValue(text(number))
        await expect(input).not.toHaveAttribute('aria-invalid', 'true')
        await expect
          .poll(async () => (await data(component))[name.toLowerCase()])
          .toBe(Number(number))
      }
    }

    // Off the step and out of range: kept, and reported by the validation
    for (const [name, number, message] of [
      ['Grid', '1.3', '"Grid" must be a multiple of 0.5'],
      ['Factor', '1.5', '"Factor" must be less than or equal to 1'],
      ['Factor', '-2', '"Factor" must be greater than or equal to 0'],
    ]) {
      const input = field(name)
      await input.fill(text(number))
      await input.blur()
      await expect(input).toHaveValue(text(number))
      await expect(input).toHaveAccessibleDescription(message)
      expect((await data(component))[name.toLowerCase()]).toBe(Number(number))
    }

    // Arrow keys step from what is typed
    await field('Grid').fill('2')
    await field('Grid').press('ArrowUp')
    await expect(field('Grid')).toHaveValue(text('2.5'))
  })
}
