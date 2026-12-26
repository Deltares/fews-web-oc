import { test, expect, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'wms/MapLegend/Levels'
const onMap = 'spatialdisplay/SpatialDisplay/Filters'

const legend = (page: Page) => page.getByRole('figure', { name: 'Map legend' })
const key = (page: Page) =>
  legend(page).getByRole('region', { name: 'Threshold levels' })
const entries = (page: Page) => key(page).locator('.threshold-key__entry')
const button = (page: Page, name: string) =>
  key(page).getByRole('button', { name: new RegExp(name) })
const more = (page: Page) =>
  key(page).getByRole('button', { name: 'Show all levels with their names' })
const fold = (page: Page) =>
  key(page).getByRole('button', { name: 'Show the levels in one line' })
const colourBar = (page: Page) => legend(page).locator('.map__colour-bar-fill')

/** The plate stays on the map, clear of the scale bar, with all its colours */
async function expectClear(page: Page) {
  await expect(async () => {
    const found = await page.getByTestId('map').evaluate((map) => {
      const box = (selector: string) =>
        map.querySelector(selector)!.getBoundingClientRect()
      const plate = box('.colourbar-container')
      const scale = box('[data-testid="scale"]')
      const colours = map.querySelector('.map-legend__colours')
      return {
        isOnMap:
          plate.top >= map.getBoundingClientRect().top &&
          plate.right <= map.getBoundingClientRect().right,
        isClear: plate.right <= scale.left || plate.bottom <= scale.top,
        hasColours:
          !colours ||
          colours.getBoundingClientRect().bottom <= plate.bottom + 1,
      }
    })
    expect(found).toEqual({ isOnMap: true, isClear: true, hasColours: true })
  }).toPass()
}

test('names each level with its count, highest first', async ({
  mount,
  page,
}) => {
  await mount(story)
  await expect(entries(page)).toHaveCount(3)
  const names = await entries(page).evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('aria-label')),
  )
  expect(names).toEqual([
    'Level: Extreme, 2 locations',
    'Level: Warning, 5 locations',
    'Level: Watch, 12 locations',
  ])
  await expect(entries(page).first()).toContainText('Extreme')
  await expect(colourBar(page)).toHaveCount(0)
})

test('selects levels like the overview, and marks them with a check', async ({
  mount,
  page,
}) => {
  await mount(story)
  await button(page, 'Warning').click()
  await expect(page.getByTestId('selected')).toHaveText('level-2')
  await expect(button(page, 'Warning')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Warning').locator('.mdi-check')).toBeVisible()
  await button(page, 'Watch').click()
  await expect(page.getByTestId('selected')).toHaveText('level-2,level-1')
})

test('is one tab stop with the arrow keys inside, kept from the map', async ({
  mount,
  page,
}) => {
  await mount(story)
  await page.evaluate(() => {
    window.addEventListener('keydown', ({ key }) => {
      document.body.dataset.keys = `${document.body.dataset.keys ?? ''}${key} `
    })
  })
  await fold(page).focus()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Extreme')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(button(page, 'Warning')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('selected')).toHaveText('level-2')
  await page.keyboard.press('Shift+Tab')
  await expect(fold(page)).toBeFocused()
  expect(await page.evaluate(() => document.body.dataset.keys)).not.toMatch(
    /Arrow/,
  )
})

test('is a part above the colours, which stay as they are', async ({
  mount,
  page,
}) => {
  await mount(story, { colours: 'gradient', levels: 'few' })
  await expect(entries(page)).toHaveCount(3)
  await expect(colourBar(page)).toHaveAttribute('width', '250')
  const [levels, colours] = await Promise.all([
    key(page).boundingBox(),
    legend(page)
      .getByRole('img', { name: /Currents/ })
      .boundingBox(),
  ])
  expect(levels!.y + levels!.height).toBeLessThanOrEqual(colours!.y)
  await expectClear(page)
})

test('folds to one line and back, and keeps the choice', async ({
  mount,
  page,
}) => {
  await mount(story)
  await fold(page).click()
  await expect(more(page)).toBeFocused()
  await expect(entries(page).first()).not.toContainText('Extreme')
  await expect(button(page, 'Extreme, 2 locations')).toBeVisible()
  await mount(story)
  await expect(more(page)).toBeVisible()
  await more(page).click()
  await expect(fold(page)).toBeFocused()
  await mount(story)
  await expect(entries(page).first()).toContainText('Extreme')
})

test('is one line with more than four levels, the highest first', async ({
  mount,
  page,
}) => {
  await mount(story, { levels: 'eight' })
  await expect(more(page)).toContainText('+')
  await expect(entries(page).first()).toHaveAccessibleName(/8 locations/)
  const shown = await entries(page).count()
  await expect(more(page)).toContainText(`+${8 - shown}`)
  await more(page).click()
  await expect(entries(page)).toHaveCount(8)
  await expectClear(page)
})

const sets = [
  'few',
  'eight',
  'longNames',
  'numbers',
  'noNames',
  'noIcons',
  'perKind',
]
for (const theme of ['light', 'dark']) {
  for (const colours of ['none', 'gradient']) {
    test(`fits a phone and passes axe: ${theme}, colours ${colours}`, async ({
      mount,
      page,
    }) => {
      for (const levels of sets) {
        await mount(story, {
          width: 390,
          density: 'touch',
          levels,
          theme,
          colours,
        })
        await expect(more(page)).toBeVisible()
        await expectClear(page)
        await expectNoViolations(page, '.colourbar-container')
        await more(page).click()
        await expect(fold(page)).toBeVisible()
        await expectClear(page)
        await expectNoViolations(page, '.colourbar-container')
        // The next one starts without a choice
        await page.evaluate(() => sessionStorage.clear())
      }
    })
  }
}

test('leaves the room on a low map to the colours', async ({ mount, page }) => {
  await mount(story, { height: 200, colours: 'gradient' })
  await expect(more(page)).toBeVisible()
  await expectClear(page)
  await more(page).click()
  await expect(button(page, 'Extreme')).toBeVisible()
  await expectClear(page)
})

test('never has a bare number, a missing name or a cut name without a full one', async ({
  mount,
  page,
}) => {
  await mount(story, { levels: 'numbers' })
  await expect(entries(page).first()).toContainText('Level 2')
  await expect(button(page, '^Level 2, 5 locations')).toBeVisible()

  await mount(story, { levels: 'noNames' })
  await expect(entries(page).first()).toHaveText('Severity 2')
  await expect(entries(page).first().getByRole('button')).toHaveCount(0)

  await mount(story, { levels: 'longNames' })
  await expect(
    button(page, 'Water level above the crest of the summer dikes'),
  ).toHaveAttribute('title', /^Water level above the crest of the summer dikes/)
})

test('has three icons for a level and says when there are more', async ({
  mount,
  page,
}) => {
  await mount(story, { levels: 'perKind' })
  await expect(entries(page).first().locator('img')).toHaveCount(3)
  await expect(page.locator('.threshold-key__more-marks')).toHaveCount(1)
  await expect(page.locator('.threshold-key__more-marks')).toHaveAttribute(
    'data-more',
    '+1',
  )
  await expect(entries(page).last().locator('img')).toHaveCount(2)
})

test('has all icons of a level in a picture', async ({ mount, page }) => {
  await mount(story, { levels: 'perKind', isPicture: true })
  await expect(entries(page).first().locator('img')).toHaveCount(4)
  await expect(page.locator('.threshold-key__more-marks')).toHaveCount(0)
})

test('has room for touch, also in one line on its own', async ({
  mount,
  page,
}) => {
  await mount(story, { width: 390, density: 'touch' })
  const measure = () =>
    legend(page).evaluate((plate) => {
      const isHit = (button: Element) => {
        const { top, bottom, left, width } = button.getBoundingClientRect()
        const middle = (top + bottom) / 2
        return [-21, 21].every((offset) =>
          button.contains(
            document.elementFromPoint(left + width / 2, middle + offset),
          ),
        )
      }
      return {
        overflow: plate.scrollHeight - plate.clientHeight,
        sideways: plate.scrollWidth - plate.clientWidth,
        areHit: [...plate.querySelectorAll('.threshold-key button')].map(isHit),
      }
    })
  await expect(more(page)).toBeVisible()
  const folded = await measure()
  expect(folded).toMatchObject({ overflow: 0, sideways: 0 })
  expect(folded.areHit).not.toContain(false)

  await more(page).click()
  await expect(fold(page)).toBeVisible()
  const levels = await measure()
  expect(levels).toMatchObject({ overflow: 0, sideways: 0 })
  expect(levels.areHit).not.toContain(false)
})

test('names the levels in one line for screen readers in a dashboard', async ({
  mount,
  page,
}) => {
  await mount(story, { canSelect: false, width: 390 })
  await expect(more(page)).toBeVisible()
  await expect(key(page).getByRole('listitem').first()).toMatchAriaSnapshot(
    '- listitem: "Level: Extreme, 2 locations"',
  )
})

test('says that a kind is switched off, and only explains in a dashboard', async ({
  mount,
  page,
}) => {
  await mount(story, { canSelect: false, hiddenKinds: ['kind-0'] })
  await expect(entries(page)).toHaveCount(3)
  await expect(key(page).getByRole('list')).toBeVisible()
  await expect(key(page).getByRole('button')).toHaveCount(1)
  await expect(
    key(page).getByRole('img', {
      name: 'some of these locations are switched off',
    }),
  ).toHaveCount(3)
})

test.describe('on the map', () => {
  test.beforeEach(({ mount }) => mount(onMap))

  const overview = (page: Page) => page.getByRole('complementary')

  test('has the levels of the overview and the same choice', async ({
    page,
  }) => {
    await expect(entries(page)).toHaveCount(4)
    await expect(entries(page).first()).toHaveAccessibleName(
      'Level: Flood, 2 locations',
    )
    // Not crossed
    await expect(button(page, 'No precipitation')).toHaveCount(0)
    await button(page, 'Warning').click()
    await expect(
      overview(page).getByRole('button', { name: /^Level: Warning/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.map-filter-label__button')).toBeVisible()
    // The count of a level does not follow the filter
    await expect(button(page, 'Watch, 1 location')).toBeVisible()
  })

  test('goes with the locations, and marks a kind that is off', async ({
    page,
  }) => {
    await page
      .getByRole('group', { name: 'Kinds of locations' })
      .getByRole('button', { name: 'Weirs' })
      .click()
    await expect(
      button(page, 'Warning.*some of these locations are switched off'),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Show locations' }).click()
    await expect(legend(page)).toHaveCount(0)
  })

  test('has all levels in the menu, with the same choice', async ({ page }) => {
    await page
      .getByRole('button', { name: 'Kinds and selected locations' })
      .click()
    const menu = page.getByRole('list', { name: 'Threshold levels' })
    await expect(menu.getByRole('button')).toHaveCount(5)
    await expect(menu.getByRole('button', { name: /Flood/ })).toContainText(
      'uses the icon of the location',
    )
    await menu.getByRole('button', { name: /Extreme/ }).click()
    await expect(menu.getByRole('button', { name: /Extreme/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(button(page, 'Extreme')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expectNoViolations(page, '.map-control-panel')
  })
})

test('does not say that a level is not crossed when FEWS only counts', async ({
  mount,
  page,
}) => {
  await mount('spatialdisplay/SpatialDisplay/CountOnly')
  await page
    .getByRole('button', { name: 'Kinds and selected locations' })
    .click()
  const menu = page.getByRole('list', { name: 'Threshold levels' })
  await expect(menu.getByRole('button', { name: /Warning/ })).toContainText(
    'Count not available',
  )
  await expect(menu).not.toContainText('not crossed')
})
