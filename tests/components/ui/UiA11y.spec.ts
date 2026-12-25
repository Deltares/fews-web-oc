import { test, expect, type Locator, type Page } from '@playwright/test'
import { analyze, expectNoViolations, formatViolations } from '../axe'

// Keyboard and accessibility (axe) tests of the ui library (#2427). Pointer,
// layout and density behaviour is tested in the other Ui*.spec.ts files.

const combinations = [
  { theme: 'light', density: 'compact' },
  { theme: 'dark', density: 'compact' },
  { theme: 'light', density: 'touch' },
  { theme: 'dark', density: 'touch' },
] as const

/** The stories with all combinations, `matrixOf` in storyFrame.ts */
const matrices = [
  'alert/UiAlert',
  'badge/UiBadge',
  'button/UiButton',
  'card/UiCard',
  'chip/UiChip',
  'date-time/UiDateTime',
  'dialog/UiDialog',
  'divider/UiDivider',
  'drawer/UiNavigationDrawer',
  'expansion/UiExpansionPanels',
  'field/UiFormControls',
  'field/UiTextField',
  'icon/UiIcon',
  'layout/UiLayout',
  'list/UiList',
  'menu/UiMenu',
  'popover/UiPopover',
  'progress/UiProgress',
  'scroll-index/UiScrollIndex',
  'segmented/UiSegmentedControl',
  'select/UiSelect',
  'skeleton/UiSkeleton',
  'tabs/UiTabs',
  'theme/UiThemeProvider',
  'timeline/UiTimeline',
  'toast/UiToast',
  'toolbar/UiToolbar',
  'tooltip/UiTooltip',
  'tree/UiTree',
  'virtual/UiVirtualList',
]

test.describe('matrix stories', () => {
  for (const story of matrices) {
    test(`${story}: light/dark × compact/touch without axe violations`, async ({
      mount,
      page,
    }) => {
      const component = await mount(`ui/${story}/Matrix`)
      for (const { theme, density } of combinations) {
        const cell = component.getByRole('region', {
          name: `${theme} ${density}`,
        })
        await expect(cell).toBeVisible()
        await expect(cell.getByTestId('ui-frame').first()).toHaveAttribute(
          'data-theme',
          theme,
        )
      }
      const violations = await analyze(page, '[data-testid="ui-matrix"]')
      expect(violations, formatViolations(violations)).toEqual([])
    })
  }
})

/**
 * Checks an open overlay or an interactive state with axe in every theme
 * and density. `open` brings the story into the state to check.
 */
function axeInEveryCombination(
  story: string,
  open: (component: Locator, page: Page) => Promise<void>,
) {
  for (const props of combinations) {
    test(`${story.split('/').pop()}: no axe violations, ${props.theme} ${props.density}`, async ({
      mount,
      page,
    }) => {
      const component = await mount(story, props)
      await open(component, page)
      await expectNoViolations(page)
    })
  }
}

test.describe('UiMenu', () => {
  test('opens, moves and chooses with the keyboard only', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/menu/UiMenu/Nested')
    const trigger = component.getByRole('button', { name: 'Actions' })
    await page.keyboard.press('Tab')
    await expect(trigger).toBeFocused()
    await expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    await page.keyboard.press('Enter')
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(menu.getByRole('menuitem', { name: 'Refresh' })).toBeFocused()
    await page.keyboard.press('End')
    await expect(
      menu.getByRole('menuitem', { name: 'Export as' }),
    ).toBeFocused()
    await page.keyboard.press('Home')
    await expect(menu.getByRole('menuitem', { name: 'Refresh' })).toBeFocused()
    // Typeahead
    await page.keyboard.press('d')
    await expect(menu.getByRole('menuitem', { name: 'Download' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()

    await page.keyboard.press('ArrowDown')
    await expect(menu).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(menu).toBeHidden()
    await expect(component.getByTestId('action')).toHaveText('download')
    await expect(trigger).toBeFocused()
  })

  axeInEveryCombination('ui/menu/UiMenu/Nested', async (component, page) => {
    await component.getByRole('button', { name: 'Actions' }).click()
    await page.getByRole('menuitem', { name: 'Export as' }).hover()
    await expect(page.getByRole('menuitem', { name: 'CSV' })).toBeVisible()
  })
})

test.describe('UiDialog', () => {
  test('opens with the keyboard, keeps Tab inside and returns focus', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    const component = await mount('ui/dialog/UiDialog/Dialogs')
    const edit = component.getByRole('button', { name: 'Edit' })
    await edit.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Edit location' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    // Tab and Shift+Tab never leave the dialog
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      expect(
        await dialog.evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(edit).toBeFocused()
  })

  axeInEveryCombination(
    'ui/dialog/UiDialog/Dialogs',
    async (component, page) => {
      await page.setViewportSize({ width: 1024, height: 768 })
      await component.getByRole('button', { name: 'Edit' }).click()
      await expect(
        page.getByRole('dialog', { name: 'Edit location' }),
      ).toBeVisible()
    },
  )
})

test.describe('UiPopover', () => {
  test('opens with the keyboard, moves focus in and back', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/popover/UiPopover/Popovers')
    const filter = component.getByRole('button', { name: 'Filter' })
    await filter.focus()
    await page.keyboard.press('Enter')
    const popover = page.getByRole('dialog', { name: 'Filter locations' })
    await expect(popover).toBeVisible()
    await expect(filter).toHaveAttribute('aria-expanded', 'true')
    // Focus moves into the popover; type and apply without a pointer
    await expect
      .poll(() => popover.evaluate((el) => el.contains(document.activeElement)))
      .toBe(true)
    const name = popover.getByRole('textbox', { name: 'Name contains' })
    await name.focus()
    await name.fill('Kaub')
    await page.keyboard.press('Tab')
    await expect(popover.getByRole('button', { name: 'Apply' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(popover).toBeHidden()
    await expect(component.getByTestId('applied')).toHaveText('Kaub')
    await expect(filter).toBeFocused()
  })

  axeInEveryCombination(
    'ui/popover/UiPopover/Popovers',
    async (component, page) => {
      await component.getByRole('button', { name: 'Filter' }).click()
      await expect(
        page.getByRole('dialog', { name: 'Filter locations' }),
      ).toBeVisible()
    },
  )

  axeInEveryCombination(
    'ui/popover/UiPopover/Sheet',
    async (component, page) => {
      await component.getByRole('button', { name: 'Filter' }).click()
      await expect(
        page.getByRole('dialog', { name: 'Filter locations' }),
      ).toBeVisible()
    },
  )
})

test.describe('UiTree', () => {
  test('Home, End, * and typeahead', async ({ mount, page }) => {
    const component = await mount('ui/tree/UiTree/Basic')
    const tree = component.getByRole('tree', { name: 'Topology' })
    const item = (name: string) => tree.getByRole('treeitem', { name })
    await page.keyboard.press('Tab')
    await expect(item('Rhine')).toBeFocused()
    // End goes to the last visible item, also when it is disabled
    await page.keyboard.press('End')
    await expect(item('Archive')).toBeFocused()
    await expect(item('Archive')).toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('Home')
    await expect(item('Rhine')).toBeFocused()
    // * expands all siblings of the focused item
    await page.keyboard.press('*')
    await expect(item('Meuse')).toHaveAttribute('aria-expanded', 'true')
    // Typeahead
    await page.keyboard.press('v')
    await expect(item('Venlo')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('value')).toHaveText('venlo')
    // One tab stop: Tab leaves the tree
    await page.keyboard.press('Tab')
    expect(
      await tree.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(false)
  })

  axeInEveryCombination('ui/tree/UiTree/Checkable', async (component) => {
    await expect(component.getByRole('tree')).toBeVisible()
  })
})

test.describe('form inputs', () => {
  test('checkbox, switch and slider work with the keyboard only', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/field/UiFormControls/Controls')
    const checkbox = component.getByRole('checkbox', {
      name: 'Acknowledge warning',
    })
    await checkbox.focus()
    await page.keyboard.press('Space')
    await expect(checkbox).toBeChecked()
    await expect(component.getByTestId('checkbox')).toHaveText('true')

    const toggle = component.getByRole('switch', { name: 'Enable alerts' })
    await toggle.focus()
    await page.keyboard.press('Space')
    await expect(component.getByTestId('switch')).toHaveText('false')
    await expect(toggle).toHaveAttribute('aria-checked', 'false')

    const slider = component.getByRole('slider', { name: 'Opacity' })
    await slider.focus()
    await page.keyboard.press('End')
    await expect(component.getByTestId('slider')).toHaveText('100')
    await expect(slider).toHaveValue('100')
    await expect(slider).toHaveAttribute('aria-valuetext', '100')
    await page.keyboard.press('Home')
    await expect(component.getByTestId('slider')).toHaveText('0')
    await page.keyboard.press('ArrowUp')
    await expect(component.getByTestId('slider')).toHaveText('10')
  })

  test('number field steps with the arrow keys', async ({ mount, page }) => {
    const component = await mount('ui/field/UiFormControls/Controls')
    const threshold = component.getByRole('textbox', { name: 'Threshold' })
    await threshold.fill('1')
    await page.keyboard.press('ArrowUp')
    await expect(component.getByTestId('threshold')).toHaveText('1.5')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(component.getByTestId('threshold')).toHaveText('0.5')
  })

  test('an invalid field is announced and linked to its error', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/field/UiFormControls/ValidationForm')
    await component.getByRole('button', { name: /submit|save/i }).click()
    const name = component.getByRole('textbox', { name: 'Name' })
    await expect(name).toHaveAttribute('aria-invalid', 'true')
    await expect(name).toHaveAccessibleDescription(/.+/)
    await expectNoViolations(page)
  })

  axeInEveryCombination(
    'ui/field/UiFormControls/Controls',
    async (component) => {
      await component.getByRole('textbox', { name: 'Notes' }).fill('Note')
    },
  )

  axeInEveryCombination('ui/select/UiSelect/Default', async (component) => {
    await component.getByRole('combobox').first().click()
    await expect(component.page().getByRole('listbox')).toBeVisible()
  })
})

test.describe('date pickers', () => {
  test('a calendar dialog works with the keyboard only', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/date-time/UiDateTime/Pickers')
    const open = component
      .getByRole('button', { name: 'Open calendar' })
      .first()
    await open.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Choose date' })
    await expect(dialog).toBeVisible()
    const day = (value: string) =>
      dialog.locator(`[data-slot="calendar-day"][data-value="${value}"]`)
    await expect(day('2026-10-16')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(day('2026-10-17')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(day('2026-10-24')).toBeFocused()
    await page.keyboard.press('PageDown')
    await expect(day('2026-11-24')).toBeFocused()
    await page.keyboard.press('PageUp')
    await page.keyboard.press('Enter')
    await expect(dialog).toBeHidden()
    await expect(component.getByTestId('single')).toHaveText('2026-10-24')
    await expect(open).toBeFocused()

    // Escape closes without a change
    await page.keyboard.press('Enter')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(component.getByTestId('single')).toHaveText('2026-10-24')
  })

  axeInEveryCombination(
    'ui/date-time/UiDateTime/Pickers',
    async (component, page) => {
      await component
        .getByRole('button', { name: 'Open calendar' })
        .nth(1)
        .click()
      await expect(page.getByRole('dialog')).toBeVisible()
    },
  )

  axeInEveryCombination(
    'ui/date-time/UiDateTime/DateTimeRangePicker',
    async (component) => {
      await expect(component.getByTestId('dt-range')).toBeAttached()
    },
  )

  axeInEveryCombination(
    'ui/date-time/UiDateTime/PeriodPicker',
    async (component) => {
      await expect(component.getByTestId('period')).toBeAttached()
    },
  )
})

test.describe('UiSegmentedControl', () => {
  test('one tab stop; arrow keys check the next enabled item', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/segmented/UiSegmentedControl/Segmented')
    const view = component.getByRole('radiogroup', { name: 'View' })
    const list = view.getByRole('radio', { name: 'List' })
    const grid = view.getByRole('radio', { name: 'Grid' })
    await page.keyboard.press('Tab')
    await expect(list).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(grid).toBeFocused()
    await expect(grid).toHaveAttribute('aria-checked', 'true')
    await expect(component.getByTestId('view')).toHaveText('grid')
    // Board is disabled, so the arrow key stays on Grid or wraps to List
    await page.keyboard.press('ArrowRight')
    await expect(view.getByRole('radio', { name: 'Board' })).not.toBeFocused()
    await page.keyboard.press('Tab')
    await expect(
      component
        .getByRole('radiogroup', { name: 'Status' })
        .getByRole('radio', { checked: true }),
    ).toBeFocused()
  })

  axeInEveryCombination(
    'ui/segmented/UiSegmentedControl/Segmented',
    async (component) => {
      await expect(component.getByRole('radiogroup').first()).toBeVisible()
    },
  )
})

test.describe('UiTabs', () => {
  test('Home and End select the first and last enabled tab', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/tabs/UiTabs/Tabs')
    const list = component.getByRole('tablist', { name: 'Analysis' })
    const functions = list.getByRole('tab', { name: 'Functions' })
    await page.keyboard.press('Tab')
    await expect(functions).toBeFocused()
    await page.keyboard.press('End')
    const last = list.getByRole('tab').last()
    await expect(last).toBeFocused()
    await page.keyboard.press('Home')
    await expect(functions).toBeFocused()
    await expect(functions).toHaveAttribute('aria-selected', 'true')
    // Tab moves from the selected tab to its panel
    await page.keyboard.press('Tab')
    const panel = component.getByRole('tabpanel')
    await expect
      .poll(() =>
        panel.evaluate(
          (el) =>
            el === document.activeElement ||
            el.contains(document.activeElement),
        ),
      )
      .toBe(true)
  })

  axeInEveryCombination('ui/tabs/UiTabs/Tabs', async (component) => {
    await expect(component.getByRole('tablist').first()).toBeVisible()
  })
})
