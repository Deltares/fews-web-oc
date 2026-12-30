import { test, expect } from '@playwright/test'
import type { ColumnItem } from './ColumnItem'

test.describe('ColumnMenu', () => {
  test('should render root list with items', async ({ mount }) => {
    const component = await mount('general/ColumnMenu/RootList')
    // Without a title there is no bar, and the list starts at the top
    await expect(component.getByTestId('column-menu--toolbar')).toHaveCount(0)
    const top = async (testId: string) =>
      (await component.getByTestId(testId).first().boundingBox())!.y
    expect(await top('column-menu--item')).toBeCloseTo(
      await top('column-menu--window'),
      0,
    )
    // Check that items are visible (window container uses CSS that may hide it)
    await expect(component.getByTestId('column-menu--item')).toHaveText([
      'Item 1',
      'Item 2',
      'Item 3',
    ])
  })

  test('should render Item 1 children', async ({ mount }) => {
    const component = await mount('general/ColumnMenu/WithActive')
    await expect(component.getByTestId('column-menu--toolbar')).toBeVisible()
    await expect(component.getByTestId('column-menu--toolbar')).toHaveText(
      'Item 1',
    )
    // Check that children are visible (window container uses CSS that may hide it)
    await expect(component.getByTestId('column-menu--item')).toHaveText([
      'Item 1.1',
      'Item 1.2',
    ])
  })

  test('should open Item 1', async ({ mount }) => {
    const component = await mount('general/ColumnMenu/Interactive')
    await component.getByText('Item 1').click()
    await expect(component.getByTestId('column-menu--toolbar')).toHaveText(
      'Item 1',
    )
    await expect(
      component
        .getByTestId('column-menu--window-item')
        .getByTestId('column-menu--item'),
    ).toHaveText(['Item 1.1', 'Item 1.2'])
  })

  test('should go back to the root when starting at a leaf', async ({
    mount,
  }) => {
    const component = await mount('general/ColumnMenu/WithActiveLeaf')
    await expect(component.getByTestId('column-menu--toolbar')).toHaveText(
      'Item 1',
    )
    await expect(component.getByTestId('column-menu--item')).toHaveText([
      'Item 1.1',
      'Item 1.2',
    ])

    await component
      .getByTestId('column-menu--toolbar')
      .getByRole('button')
      .click()

    await expect(component.getByTestId('column-menu--toolbar')).toHaveCount(0)
    await expect(
      component
        .getByTestId('column-menu--window-item')
        .getByTestId('column-menu--item'),
    ).toHaveText(['Item 1', 'Item 2', 'Item 3'])
  })

  test('should go back one level when starting at a deep leaf', async ({
    mount,
  }) => {
    const component = await mount('general/ColumnMenu/WithDeepActiveLeaf')
    await expect(component.getByTestId('column-menu--toolbar')).toHaveText(
      'A.B',
    )

    await component
      .getByTestId('column-menu--toolbar')
      .getByRole('button')
      .click()

    await expect(component.getByTestId('column-menu--toolbar')).toHaveText('A')
    await expect(
      component
        .getByTestId('column-menu--window-item')
        .getByTestId('column-menu--item'),
    ).toHaveText(['A.B'])
  })

  test('the bar grows with the slide, so the lists do not jump', async ({
    mount,
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const component = await mount('general/ColumnMenu/Interactive')
    const list = component.getByTestId('column-menu--window')
    const before = (await list.boundingBox())!.y
    // The top of the lists in each frame after the click
    const tops = page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const seen: number[] = []
          const read = () => {
            const window = document.querySelector('.column-menu--window')!
            seen.push(window.getBoundingClientRect().top)
            if (seen.length < 60) requestAnimationFrame(read)
            else resolve(seen)
          }
          requestAnimationFrame(read)
        }),
    )
    await component.getByText('Item 1').click()
    const seen = await tops
    const toolbar = component.getByTestId('column-menu--toolbar')
    const height = (await toolbar.boundingBox())!.height
    expect(height).toBeGreaterThan(30)
    expect(seen.at(-1)! - before).toBeCloseTo(height, 0)
    const steps = seen.map((top, i) => top - (seen[i - 1] ?? before))
    expect(Math.max(...steps)).toBeLessThan(height / 2)

    await toolbar.getByRole('button').click()
    await expect(toolbar).toHaveCount(0)
    await expect.poll(async () => (await list.boundingBox())!.y).toBe(before)
  })

  test('the keyboard focus goes along to the next and the previous level', async ({
    mount,
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const component = await mount('general/ColumnMenu/Long')
    const back = component
      .getByTestId('column-menu--toolbar')
      .getByRole('button')
    const item = (name: string) =>
      component.getByRole('button', { name, exact: true })
    const leaf = (name: string) =>
      component.getByRole('link', { name, exact: true })

    await item('Choose elsewhere').focus()
    await page.keyboard.press('Tab')
    await expect(item('Area 1')).toBeFocused()
    // Far down, where the list has to render and scroll first
    await page.keyboard.press('End')
    await expect(item('Area 60')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(leaf('Level 60')).toBeFocused()

    // The level that slid out is gone
    await expect(component.getByTestId('column-menu--window-item')).toHaveCount(
      1,
    )
    // The item that was come from, not the first one
    await page.keyboard.press('Shift+Tab')
    await expect(back).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(item('Area 60')).toBeFocused()
    await expect(item('Area 60')).toBeInViewport()
    // The focus did not scroll the sliding levels aside
    expect(
      await component
        .getByTestId('column-menu--window')
        .evaluate((element) => element.scrollLeft),
    ).toBe(0)
  })

  test('the back button keeps the focus while it is there', async ({
    mount,
    page,
  }) => {
    const component = await mount('general/ColumnMenu/WithDeepActiveLeaf')
    const back = component
      .getByTestId('column-menu--toolbar')
      .getByRole('button')

    await page.keyboard.press('Tab')
    await expect(back).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(back).toHaveText('A')
    await expect(back).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(back).toHaveCount(0)
    await expect(
      component.getByRole('button', { name: 'A', exact: true }),
    ).toBeFocused()
  })

  test('a mouse user gets no focus on the next level', async ({ mount }) => {
    const component = await mount('general/ColumnMenu/Long')
    await component.getByRole('button', { name: 'Area 2', exact: true }).click()
    await expect(component.getByTestId('column-menu--item')).toHaveText([
      'Level 2',
      'Discharge 2',
    ])
    await expect(
      component.getByRole('link', { name: 'Level 2' }),
    ).not.toBeFocused()
  })

  test('a level that changes from outside leaves the focus there', async ({
    mount,
    page,
  }) => {
    const component = await mount('general/ColumnMenu/Long')
    const outside = component.getByRole('button', { name: 'Choose elsewhere' })

    await outside.focus()
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('column-menu--toolbar')).toHaveText(
      'Area 3',
    )
    await expect(outside).toBeFocused()
  })
})
