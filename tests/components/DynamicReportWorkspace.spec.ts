import { test, expect, type Locator, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'reports/DynamicReportWorkspace/Report'

// Headless Chromium hides all scrollbars
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

test.beforeEach(async ({ page }) => {
  await page.route('**/test-fews/**', (route) =>
    route.request().url().includes('missing.css')
      ? route.fulfill({ status: 404 })
      : route.fulfill({ json: { permissions: [] } }),
  )
})

const getScroller = (component: Locator) =>
  component.getByRole('region', { name: 'Station forecast' })

/** Type in the comment of the report */
async function typeComment(component: Locator, page: Page, text: string) {
  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(component.locator('.tiptap')).toBeFocused()
  await component.locator('.tiptap #comment').click()
  await page.keyboard.type(text)
  await expect(component.locator('#comment')).toContainText(text)
}

test('typed text survives an automatic step and a step by hand', async ({
  mount,
  page,
}) => {
  const component = await mount(story)
  await typeComment(component, page, 'High ')
  const editor = component.locator('.tiptap')
  await component.getByRole('button', { name: 'Automatic step' }).click()

  const notice = component.getByRole('status').first()
  await expect(notice).toContainText('The display is now at 25 Dec 2026')
  await expect(component.locator('#comment')).toContainText('High ')
  await expect(component.locator('#report-time')).toHaveText('03:30')

  // The keyboard is back in the editor
  await component.getByRole('button', { name: 'Keep edits' }).click()
  await expect(notice).toBeEmpty()
  await expect(editor).toBeFocused()
  await page.keyboard.type('water ')
  await component.getByRole('button', { name: 'Done' }).click()
  await expect(editor).toHaveCount(0)
  await expect(component.locator('#comment')).toContainText('water ')
  await expect(component.getByTestId('report-edit-state')).toContainText(
    'Edited, not saved to FEWS',
  )

  await component.getByRole('button', { name: 'Next' }).click()
  await expect(notice).toContainText('25 Dec 2026')
  await component.getByRole('button', { name: 'Discard and update' }).click()
  await expect(component.locator('#report-time')).toHaveText('03:50')
  await expect(component.locator('#comment')).toHaveText(
    'Comment of the forecaster.',
  )
  await expect(
    component.getByRole('button', { name: 'Edit', exact: true }),
  ).toBeFocused()
})

test('a new report does not take the focus to an editor without edits', async ({
  mount,
}) => {
  const component = await mount(story)
  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(component.locator('.tiptap')).toBeFocused()
  const step = component.getByRole('button', { name: 'Automatic step' })
  await step.click()
  await expect(component.locator('.tiptap #report-time')).toHaveText('03:40')
  await expect(step).toBeFocused()
  await expect(component.getByTestId('report-edit-state')).toHaveCount(0)
})

test('the editor looks like the report', async ({ mount }) => {
  const component = await mount(story)
  const measure = () =>
    component.locator('table').evaluate((table) => ({
      head: getComputedStyle(table.querySelector('thead')!).backgroundColor,
      height: table.getBoundingClientRect().height,
      width: table.getBoundingClientRect().width,
    }))
  await expect(component.locator('table')).toBeVisible()
  const report = await measure()
  expect(report.head).toBe('rgb(14, 40, 65)')
  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(component.locator('.tiptap')).toBeVisible()
  const editor = await measure()
  expect(editor.head).toBe(report.head)
  expect(Math.abs(editor.height - report.height)).toBeLessThan(2)
  expect(Math.abs(editor.width - report.width)).toBeLessThan(2)
})

test.describe('paper', () => {
  const colors = async (component: Locator) => {
    await expect(component.locator('#comment')).toBeVisible()
    return {
      area: await getScroller(component).evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
      scheme: await getScroller(component).evaluate(
        (element) => getComputedStyle(element).colorScheme,
      ),
      text: await component
        .locator('#comment')
        .evaluate((element) => getComputedStyle(element).color),
      input: await component
        .getByLabel('Value at')
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    }
  }
  const paper = {
    area: 'rgb(255, 255, 255)',
    scheme: 'light',
    text: 'rgb(0, 0, 0)',
    input: 'rgb(255, 255, 255)',
  }

  for (const theme of ['light', 'dark']) {
    test(`a report without dark rules is dark text on paper in ${theme} theme`, async ({
      mount,
    }) => {
      const component = await mount(story, { theme })
      expect(await colors(component)).toEqual(paper)
    })
  }

  test('a report with dark rules is dark in dark theme only', async ({
    mount,
  }) => {
    const component = await mount(story, { theme: 'dark', kind: 'dark' })
    expect(await colors(component)).toEqual({
      area: 'rgb(20, 30, 40)',
      scheme: 'dark',
      text: 'rgb(238, 238, 238)',
      input: 'rgb(33, 33, 33)',
    })
  })

  test('a report with dark rules is on paper in light theme', async ({
    mount,
  }) => {
    const component = await mount(story, { kind: 'dark' })
    expect(await colors(component)).toEqual(paper)
  })

  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`in a browser with the ${colorScheme} colour scheme`, () => {
      test.use({ colorScheme })

      test('a report with a rule for it is on paper in light theme', async ({
        mount,
      }) => {
        const component = await mount(story, { kind: 'darkQuery' })
        expect(await colors(component)).toEqual(paper)
      })

      test('a report with a rule for it is dark in dark theme', async ({
        mount,
      }) => {
        const component = await mount(story, {
          theme: 'dark',
          kind: 'darkQuery',
        })
        expect(await colors(component)).toMatchObject({
          area: 'rgba(0, 0, 0, 0)',
          scheme: 'dark',
          text: 'rgb(238, 238, 238)',
        })
      })
    })
  }

  // A report without paper has to get its own colours from the same rule
  const light = 'rgb(238, 238, 238)'
  const darkQuery = '@media (prefers-color-scheme: dark)'
  for (const [rule, isApplied] of [
    ['.dark :scope p', true],
    ['.dark > :scope p', true],
    ['.dark & p', true],
    ['p:is(.dark *)', true],
    ['p:where(.dark *)', true],
    [`${darkQuery} p`, true],
    ['.dark p', false],
    ['.dark .dynamic-report p', false],
    ['.legend .dark p', false],
    [`${darkQuery} :root p`, false],
    [`${darkQuery} body p`, false],
    [`${darkQuery} .dark p`, false],
  ] as const) {
    test(`"${rule}" ${isApplied ? 'replaces' : 'keeps'} the paper in dark theme`, async ({
      mount,
    }) => {
      const selector = rule.replace(`${darkQuery} `, '')
      const style = `${selector} { color: ${light} }`
      const component = await mount(story, {
        theme: 'dark',
        css: `p { color: rgb(0, 0, 0) } ${
          selector === rule ? style : `${darkQuery} { ${style} }`
        }`,
      })
      expect(await colors(component)).toMatchObject(
        isApplied
          ? { area: 'rgba(0, 0, 0, 0)', scheme: 'dark', text: light }
          : paper,
      )
    })
  }

  test('a report can change the paper of the whole area', async ({ mount }) => {
    const component = await mount(story, { theme: 'dark', kind: 'ownPaper' })
    expect(await colors(component)).toEqual({
      ...paper,
      area: 'rgb(250, 240, 220)',
    })
  })

  test('a report with WebOC styling follows the theme', async ({ mount }) => {
    const component = await mount(story, { theme: 'dark', kind: 'weboc' })
    expect(await colors(component)).toMatchObject({
      area: 'rgba(0, 0, 0, 0)',
      scheme: 'dark',
    })
  })
})

test('says that a style sheet failed and still prints', async ({
  mount,
  page,
  context,
}) => {
  await context.addInitScript(() => {
    window.print = () => document.body.setAttribute('data-printed', 'true')
  })
  await page.reload()
  const component = await mount(story, { kind: 'missing' })
  const message =
    'The style sheet of this report could not be loaded. The layout may differ.'
  await expect(component.getByRole('status').nth(1)).toHaveText(message)

  const popup = page.waitForEvent('popup')
  await component.getByRole('button', { name: 'Print or save as PDF' }).click()
  await expect((await popup).locator('table')).toBeVisible()
  await (await popup).close()
  await expect(component.getByText(message)).toBeVisible()
  await expect(component.getByRole('alert')).toHaveCount(0)
})

for (const width of [380, 480, 700]) {
  for (const dashboard of [true, false]) {
    test(`fits a panel of ${width} px ${dashboard ? 'in a dashboard' : 'in the full display'}`, async ({
      mount,
      page,
    }) => {
      const component = await mount(story, { width, dashboard })
      const panel = component.getByTestId('panel')
      const isNarrow = width < 560
      const exportMenu = component.getByRole('button', { name: 'Export' })
      const saveButton = component.getByRole('button', { name: 'Save as HTML' })
      await expect(exportMenu).toHaveCount(isNarrow ? 1 : 0)
      await expect(saveButton).toHaveCount(isNarrow ? 0 : 1)

      await typeComment(component, page, 'High ')
      await component.getByRole('button', { name: 'Automatic step' }).click()
      const box = (await panel.boundingBox())!
      const controls = [
        ...(await panel.locator('[data-name="ui-toolbar"] button').all()),
        component.getByRole('button', { name: 'Discard and update' }),
        component.getByRole('button', { name: 'Keep edits' }),
        component.getByTestId('report-edit-state'),
      ]
      expect(controls.length).toBeGreaterThan(7)
      for (const control of controls) {
        const { x, width: controlWidth } = (await control.boundingBox())!
        expect(x).toBeGreaterThanOrEqual(box.x)
        expect(x + controlWidth).toBeLessThanOrEqual(box.x + box.width)
      }
      await expect(
        component.getByRole('button', { name: 'Add screenshot' }),
      ).toBeVisible()

      if (isNarrow) {
        await exportMenu.click()
        await expect(
          page.getByRole('menuitem', { name: 'Print or save as PDF' }),
        ).toBeVisible()
        const download = page.waitForEvent('download')
        await page.getByRole('menuitem', { name: 'Save as HTML' }).click()
        expect((await download).suggestedFilename()).toContain('03_30')
      }
    })
  }
}

test('keeps the report while the cursor is in a value field', async ({
  mount,
}) => {
  const component = await mount(story)
  const time = component.locator('#report-time')
  const input = component.getByLabel('Value at')
  await input.focus()
  // A step that does not take the focus, as when following the time
  await component
    .getByRole('button', { name: 'Automatic step' })
    .evaluate((button: HTMLElement) => button.click())
  await expect(component.getByTestId('report-edit-state')).toBeVisible()
  await expect(time).toHaveText('03:30')
  await expect(input).toBeFocused()
  await input.blur()
  await expect(time).toHaveText('03:40')
})

test('asks to leave a page with edits in a hidden panel', async ({
  mount,
  page,
}) => {
  const component = await mount('reports/DynamicReportWorkspace/HiddenOnPage')
  await typeComment(component, page, 'High ')
  await component.getByRole('button', { name: 'Hide panel' }).click()
  await expect(component.getByTestId('panel')).toBeHidden()

  const goAway = component.getByRole('button', { name: 'Go away' })
  const dialog = page.getByRole('dialog', { name: 'Unsaved changes' })
  await goAway.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Leave' }).focus()
  await expect(dialog.getByRole('button', { name: 'Leave' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(goAway).toBeFocused()

  await goAway.click()
  await dialog.getByRole('button', { name: 'Leave' }).click()
  await expect(page.getByText('Other page')).toBeVisible()
  await expect(goAway).toBeEnabled()
  await goAway.click()
})

test('the focus stays on a control that changes with the width', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { width: 480, dashboard: true })
  const resize = (width: number) =>
    component
      .getByTestId('panel')
      .evaluate((panel, value) => (panel.style.width = `${value}px`), width)
  const button = (name: string) =>
    component.getByRole('button', { name, exact: true })

  await button('Export').focus()
  await resize(800)
  await expect(button('Save as HTML')).toBeFocused()
  await button('Print or save as PDF').focus()
  await resize(480)
  await expect(button('Export')).toBeFocused()

  // Also from the open menu
  await button('Export').click()
  await expect(page.getByRole('menuitem').first()).toBeVisible()
  await resize(800)
  await expect(button('Save as HTML')).toBeFocused()

  await button('Edit').click()
  await button('Add screenshot').focus()
  await resize(480)
  await expect(button('Add screenshot')).toBeFocused()
  await resize(800)
  await expect(button('Add screenshot')).toBeFocused()

  // Other controls keep the focus
  await button('Done').focus()
  await resize(480)
  await expect(button('Export')).toBeVisible()
  await expect(button('Done')).toBeFocused()
})

test('fills the cells of a table with a pasted one, and goes on with Tab', async ({
  mount,
  page,
}) => {
  const component = await mount(story)
  await component.getByRole('button', { name: 'Edit', exact: true }).click()
  const lastHeader = component.locator('.tiptap th').last()
  await lastHeader.click()
  // The editor knows where the cursor is after typing
  await page.keyboard.type('!')
  await expect(lastHeader).toContainText('!')
  await page.keyboard.press('Tab')
  await page.keyboard.type('First ')
  await expect(component.locator('tbody td').first()).toContainText('First ')
  await expect(component.locator('thead tr')).toHaveCount(1)

  await component.locator('.tiptap').evaluate((editor) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData(
      'text/html',
      '<table><tbody><tr><td>New 1</td><td>New 2</td></tr></tbody></table>',
    )
    editor.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await expect(component.locator('table')).toHaveCount(1)
  await expect(component.locator('tbody td').first()).toHaveText('New 1')
  await expect(component.locator('tbody td').nth(1)).toHaveText('New 2')
})

test('has one scroll container for both directions, also in a dashboard', async ({
  mount,
  page,
}) => {
  const component = await mount(story, {
    width: 480,
    height: 300,
    dashboard: true,
  })
  const scroller = getScroller(component)
  await expect(component.locator('table')).toBeVisible()
  const scrolling = await component
    .getByTestId('panel')
    .evaluate((panel) =>
      [panel, ...panel.querySelectorAll('*')]
        .filter(
          (element) =>
            /auto|scroll/.test(getComputedStyle(element).overflow) &&
            (element.scrollWidth > element.clientWidth ||
              element.scrollHeight > element.clientHeight),
        )
        .map((element) => element.className),
    )
  expect(scrolling).toHaveLength(1)
  expect(scrolling[0]).toContain('dynamic-report-root')

  // The scrollbars take room, so they are always visible
  const bars = await scroller.evaluate((element: HTMLElement) => [
    element.offsetWidth - element.clientWidth,
    element.offsetHeight - element.clientHeight,
  ])
  expect(bars).toEqual([12, 12])

  await scroller.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('PageDown')
  await expect
    .poll(() =>
      scroller.evaluate(
        (element) => element.scrollLeft > 0 && element.scrollTop > 0,
      ),
    )
    .toBe(true)
})

test('is a tab stop only when there is something to scroll', async ({
  mount,
}) => {
  const component = await mount(story, { height: 700 })
  await expect(component.locator('table')).toBeVisible()
  await expect(getScroller(component)).not.toHaveAttribute('tabindex')
  const panel = component.getByTestId('panel')
  await panel.evaluate((element) => (element.style.height = '300px'))
  await expect(getScroller(component)).toHaveAttribute('tabindex', '0')
})

test('Edit is a normal button in a dashboard, Done is filled', async ({
  mount,
}) => {
  const component = await mount(story, { dashboard: true })
  const edit = component.getByRole('button', { name: 'Edit', exact: true })
  await expect(edit).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await edit.click()
  await expect(component.getByRole('button', { name: 'Done' })).toHaveCSS(
    'background-color',
    'rgb(24, 103, 192)',
  )
})

for (const theme of ['light', 'dark']) {
  test(`has no accessibility problems in ${theme} theme`, async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { theme, width: 480, kind: 'missing' })
    await typeComment(component, page, 'High ')
    await component.getByRole('button', { name: 'Automatic step' }).click()
    await expect(component.getByText('The display is now at')).toBeVisible()
    await expectNoViolations(page, '[data-testid="panel"]')
  })
}
