import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/SpatialDisplay/Phone'
const map = '[data-testid="map-host"]'
const touch = { density: 'touch' }
const slidingRow = { ...touch, phoneControls: 'row' }

const layer = (page: Page) =>
  page.locator('[data-map-bar-layer] button').first()
const others = (page: Page) => page.locator('.map-controls-bar__others')
const locations = (page: Page) =>
  others(page).getByRole('button', { name: 'Kinds and selected locations' })
const sheet = (page: Page) => page.locator('[data-name="ui-popover"]:visible')
const warning = (page: Page) => page.locator('.map-filter-label')

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/test-fews/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M8 1 15 15H1Z"/></svg>',
    }),
  )
})

/** The controls of the bar that are not whole on the screen, or too small */
const getFaults = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector('.map-controls-bar')!
    const { left, right } = bar.getBoundingClientRect()
    const buttons = bar.querySelectorAll(
      '.map-controls-bar__layer button, .map-controls-bar__filter button, [data-phone-controls="button"] .map-controls-bar__others button',
    )
    const faults: string[] = []
    for (const element of buttons) {
      const box = element.getBoundingClientRect()
      const name = element.getAttribute('aria-label') ?? ''
      if (box.left < left - 1 || box.right > right + 1) faults.push(name)
      if (box.height < 44 || box.width < 44) faults.push(`${name}: small`)
    }
    for (const part of bar.querySelectorAll('[data-part]')) {
      const box = part.getBoundingClientRect()
      const button = part.closest('button')!.getBoundingClientRect()
      if (box.left < button.left || box.right > button.right) {
        faults.push(`cut: ${part.textContent}`)
      }
    }
    for (const text of bar.querySelectorAll('.map-filter-label__text')) {
      const range = document.createRange()
      range.selectNodeContents(text)
      const box = range.getBoundingClientRect()
      const button = text.closest('button')!.getBoundingClientRect()
      if (
        box.left < button.left ||
        box.right > button.right ||
        box.top < button.top ||
        box.bottom > button.bottom ||
        text.scrollWidth > text.clientWidth + 1
      ) {
        faults.push(`cut: ${text.textContent}`)
      }
    }
    // No two buttons of the warning over each other
    const [first, second] = bar.querySelectorAll('.map-filter-label button')
    if (first && second) {
      const a = first.getBoundingClientRect()
      const b = second.getBoundingClientRect()
      if (a.right > b.left + 1 && a.bottom > b.top + 1) faults.push('overlap')
    }
    return faults
  })

const combinations = [
  {},
  { longName: true },
  { longName: true, taskRuns: true, animated: true },
  { members: 0 },
  { periods: [] },
  { members: 0, periods: [], overlays: false },
  { grid: false },
  { locations: false },
]

for (const phoneControls of ['button', 'row']) {
  for (const props of combinations) {
    const title = JSON.stringify(props)
    test(`${phoneControls}: is one row with ${title}`, async ({
      mount,
      page,
    }) => {
      await mount(story, { ...touch, phoneControls, ...props })
      const row = page.locator('.map-controls-bar__row')
      await expect(row.locator('button').first()).toBeVisible()
      if (props.grid !== false) await expect(layer(page)).toBeVisible()
      for (const width of [430, 390, 320]) {
        await page.setViewportSize({ width, height: 844 })
        await expect.poll(() => getFaults(page), `${width} px`).toEqual([])
        expect((await row.boundingBox())!.height).toBeLessThan(50)
      }
    })
  }
}

test.describe('one button', () => {
  test('says the layer, the period and the member', async ({ mount, page }) => {
    await mount(story, touch)
    await expect(layer(page)).toHaveText(/Precipitation.*1h.*m 1\/50/)
    await expect(layer(page)).toHaveAccessibleName(
      /^Layer information: Precipitation ?, Accumulation 1 hour ?, member 1 of 50$/,
    )
  })

  test('opens a sheet with all of it, and gets the focus back', async ({
    mount,
    page,
  }) => {
    await mount(story, { ...touch, periods: ['1 hour', '3 hours'] })
    await layer(page).focus()
    await page.keyboard.press('Enter')
    await expect(sheet(page)).toBeVisible()
    await expectNoViolations(page, map)

    await sheet(page).getByText('3h', { exact: true }).click()
    await expect(layer(page)).toHaveText(/3h/)
    await sheet(page).getByRole('switch', { name: 'Accumulation' }).click()
    await expect(layer(page)).not.toHaveText(/3h/)
    await expect(
      sheet(page).getByRole('checkbox', { name: 'borders' }),
    ).toBeVisible()

    await sheet(page).getByRole('switch', { name: 'Show layer' }).click()
    await expect(layer(page)).toHaveAccessibleName(/Layer off/)

    await page.keyboard.press('Escape')
    await expect(sheet(page)).toHaveCount(0)
    await expect(layer(page)).toBeFocused()
  })

  test('has the locations behind a button of their own', async ({
    mount,
    page,
  }) => {
    await mount(story, touch)
    await locations(page).click()
    await sheet(page).getByRole('button', { name: 'Weirs' }).click()
    await expect(warning(page)).toBeVisible()
    await sheet(page).getByRole('switch', { name: 'Show locations' }).click()
    await expect(
      sheet(page).getByRole('button', { name: 'Weirs' }),
    ).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(locations(page)).toBeFocused()
  })

  test('has the task runs in the sheet', async ({ mount, page }) => {
    await mount(story, { ...touch, taskRuns: true })
    await layer(page).click()
    await sheet(page).getByRole('button', { name: 'Show task runs' }).click()
    await expect(layer(page)).toHaveAccessibleName(/task runs$/)
    await sheet(page).getByRole('button', { name: 'Select task run' }).click()
    await expect(page.getByText('Picked', { exact: true })).toBeVisible()
  })
})

test.describe('the warning', () => {
  // A finger leaves no pointer behind. A mouse stays where the sheet was, and
  // its tooltip can then cover what is under it, such as "Show all".
  test.use({ hasTouch: true })

  for (const phoneControls of ['button', 'row']) {
    test(`${phoneControls}: is whole on a line below, and Show undoes it`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 844 })
      await mount(story, { ...touch, phoneControls })
      await locations(page).tap()
      await sheet(page).getByRole('button', { name: 'Gauges' }).tap()
      await page.keyboard.press('Escape')

      await expect(warning(page)).toHaveText(/2 crossings hidden\s*Show/)
      await expect.poll(() => getFaults(page)).toEqual([])
      const row = (await page.locator('.map-controls-bar__row').boundingBox())!
      const line = (await warning(page).boundingBox())!
      expect(line.y).toBeGreaterThanOrEqual(row.y + row.height)
      await expectNoViolations(page, map)

      await warning(page).getByRole('button', { name: 'Show all' }).tap()
      await expect(warning(page)).toHaveCount(0)
    })
  }
})

test.describe('the whole warning', () => {
  const texts = {
    'en-GB': '2 crossings hidden',
    de: '2 Überschreitungen ausgeblendet',
  }
  for (const phoneControls of ['button', 'row']) {
    for (const [locale, text] of Object.entries(texts)) {
      for (const level of [undefined, 'watch']) {
        test(`${phoneControls}, ${locale}, level ${level}`, async ({
          mount,
          page,
        }) => {
          await mount(story, { ...touch, phoneControls, locale, level })
          await others(page).locator('button[aria-haspopup]').last().click()
          await sheet(page).getByRole('button', { name: 'Gauges' }).click()
          await page.keyboard.press('Escape')
          for (const width of [430, 390, 320]) {
            await page.setViewportSize({ width, height: 844 })
            await expect(
              warning(page).locator('.map-filter-label__text'),
            ).toHaveText(text)
            await expect.poll(() => getFaults(page), `${width} px`).toEqual([])
          }
        })
      }
    }
  }
})

test.describe('with the status line', () => {
  // A phone on its side is told from a small window by that
  test.use({ hasTouch: true })

  type StoryWindow = Window & {
    storyMap: MapLibreMap
    storyPictures?: 'wait' | 'fail'
  }
  const status = (page: Page) => page.getByTestId('map-status')
  const near: [number, number] = [4.8, 52]
  const states = {
    loading: {
      pictures: 'wait',
      center: near,
      text: { 'en-GB': /^Loading .+/, de: /wird geladen/ },
    },
    failed: {
      pictures: 'fail',
      center: near,
      text: {
        'en-GB': /failed · map shows an earlier.*Retry$/,
        de: /fehlgeschlagen · Karte zeigt ein früheres Bild.*versuchen$/,
      },
    },
    outside: {
      pictures: undefined,
      center: [40, 20] as [number, number],
      text: { 'en-GB': /outside.*Zoom to it$/, de: /außerhalb.*zoomen$/ },
    },
  } as const
  const sizes = [
    [430, 844],
    [390, 844],
    [320, 700],
    [844, 390],
    [667, 375],
  ]

  /** What is over something else on the map, cut off or outside the map */
  const getCollisions = (page: Page) =>
    page.evaluate(() => {
      const map = document.querySelector('[data-testid="map-host"]')!
      const parts = Object.entries({
        layer: '.map-controls-bar__layer',
        others: '.map-controls-bar__others',
        warning: '.map-filter-label',
        status: '[data-testid="map-status"]',
        zoomTo: '[data-testid="zoom-to"]',
        corner: '.maplibregl-ctrl-top-right > *',
        legend: '.map-legend__plate',
        slider: '.spatial-display__slider',
      }).flatMap(([name, selector]) =>
        [...map.querySelectorAll(selector)].map((element) => ({
          name,
          element,
          box: element.getBoundingClientRect(),
        })),
      )
      const faults: string[] = []
      const frame = map.getBoundingClientRect()
      for (const name of ['layer', 'warning', 'status', 'zoomTo', 'legend']) {
        if (!parts.some((part) => part.name === name && part.box.width > 0)) {
          faults.push(`no ${name}`)
        }
      }
      parts.forEach(({ name, element, box: a }, index) => {
        if (a.left < frame.left || a.right > frame.right) {
          faults.push(`${name}: outside`)
        }
        for (const other of parts.slice(index + 1)) {
          const b = other.box
          const isOver =
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
          const isInside =
            element.contains(other.element) || other.element.contains(element)
          // The row has room for its shadows around it
          const isShadow = name === 'layer' && other.name === 'others'
          if (isOver && !isInside && !isShadow) {
            faults.push(`${name} over ${other.name}`)
          }
        }
      })
      const plate = map.querySelector('[data-testid="map-status"]')
      if (plate && plate.scrollWidth > plate.clientWidth + 1) {
        faults.push('status: cut')
      }
      return faults
    })

  for (const phoneControls of ['button', 'row']) {
    for (const locale of ['en-GB', 'de'] as const) {
      for (const [name, state] of Object.entries(states)) {
        test(`${phoneControls}, ${locale}, ${name}: nothing overlaps`, async ({
          mount,
          page,
        }) => {
          await mount(story, { ...touch, phoneControls, locale, box: true })
          await others(page).locator('button[aria-haspopup]').last().click()
          await sheet(page).getByRole('button', { name: 'Gauges' }).click()
          await page.keyboard.press('Escape')
          await expect(warning(page)).toBeVisible()
          // The first picture is on the map
          await page.waitForFunction(() => 'storyMap' in window)
          await expect(status(page)).toBeHidden()
          await page.evaluate(
            ({ pictures, center }) => {
              const story = window as unknown as StoryWindow
              story.storyPictures = pictures
              story.storyMap.jumpTo({ center, zoom: 7 })
            },
            { pictures: state.pictures, center: state.center },
          )
          for (const [width, height] of sizes) {
            await page.setViewportSize({ width, height })
            await expect(status(page)).toHaveText(state.text[locale])
            await expect
              .poll(() => getCollisions(page), `${width} x ${height}`)
              .toEqual([])
            await expect.poll(() => getFaults(page), `${width} px`).toEqual([])
          }
        })
      }
    }
  }
})

test('the focus goes to the locations when Show is used by keyboard', async ({
  mount,
  page,
}) => {
  await mount(story, touch)
  await locations(page).click()
  await sheet(page).getByRole('switch', { name: 'Show locations' }).click()
  await page.keyboard.press('Escape')
  await warning(page).getByRole('button', { name: 'Show all' }).focus()
  await page.keyboard.press('Enter')
  await expect(warning(page)).toHaveCount(0)
  await expect(locations(page)).toBeFocused()
})

test('the keys of the period and the member open the sheet there', async ({
  mount,
  page,
}) => {
  await mount(story, { periods: ['1 hour', '3 hours'] })
  await expect(layer(page)).toHaveText(/1h/)
  await page.keyboard.press('a')
  await expect(sheet(page).getByRole('radio', { name: '1h' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toHaveCount(0)
  await page.keyboard.press('e')
  await expect(sheet(page).getByLabel('Member', { exact: true })).toBeFocused()
})

test.describe('a sliding row', () => {
  const arrow = (page: Page) => page.locator('.map-controls-bar__arrow')

  test('has an arrow at its end at every width where it goes on', async ({
    mount,
    page,
  }) => {
    await mount(story, slidingRow)
    await expect(arrow(page)).toBeVisible()
    for (let width = 320; width <= 430; width += 10) {
      await page.setViewportSize({ width, height: 844 })
      const look = () =>
        page.evaluate(() => {
          const box = (selector: string) =>
            document.querySelector(selector)!.getBoundingClientRect()
          const arrow = box('.map-controls-bar__arrow')
          return {
            empty: Math.round(box('.map-controls-bar').right - arrow.right),
            arrow: arrow.width >= 24 && arrow.height >= 44,
          }
        })
      await expect.poll(look, `${width} px`).toEqual({ empty: 0, arrow: true })
    }
  })

  /** What shows of each control, not under the arrow, and how much can */
  const getControls = (page: Page) =>
    others(page).evaluate((element) => {
      const row = element.getBoundingClientRect()
      const arrow = element
        .querySelector('.map-controls-bar__arrow')
        ?.getBoundingClientRect()
      const end = arrow?.left ?? row.right
      const buttons = element.querySelectorAll<HTMLElement>(
        '.control-chip button',
      )
      return [...buttons].map((button) => {
        const { left, right, width } = button.getBoundingClientRect()
        const shown = Math.min(right, end) - Math.max(left, row.left)
        return {
          isWhole: shown >= width - 1,
          canBeWhole: width <= end - row.left - 4,
          hasFocus: button === document.activeElement,
        }
      })
    })

  /** Not click(), which first slides the row to get the arrow into view */
  async function tapArrow(page: Page) {
    const box = (await arrow(page).boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  }

  test('shows each control whole once with the arrow', async ({
    mount,
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mount(story, slidingRow)
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      await others(page).evaluate((element) => element.scrollTo({ left: 0 }))
      await expect(arrow(page)).toBeVisible()

      const stops = [await getControls(page)]
      while (await arrow(page).isVisible()) {
        const before = await getScroll(page)
        await tapArrow(page)
        await expect.poll(() => getScroll(page)).toBeGreaterThan(before)
        // The arrow goes when the row is told that it is at its end
        await page.waitForTimeout(50)
        stops.push(await getControls(page))
      }
      stops[0].forEach(({ canBeWhole }, index) => {
        const isWholeOnce = stops.some((stop) => stop[index].isWhole)
        // At 320 px the member is wider than the row
        expect(isWholeOnce || !canBeWhole, `${width} px, ${index}`).toBe(true)
      })
      // Nothing is over the last ones, and the arrow did not take the focus
      expect(stops.at(-1)!.at(-1)!.isWhole, `${width} px`).toBe(true)
      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(
        'BODY',
      )
    }
  })

  test('shows a control with the focus beside the arrow', async ({
    mount,
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 844 })
    await mount(story, slidingRow)
    await expect(arrow(page)).toBeVisible()
    await layer(page).focus()
    let count = 0
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press(key)
        await page.waitForTimeout(50)
        const focused = (await getControls(page)).find((c) => c.hasFocus)
        if (!focused?.canBeWhole) continue
        count++
        expect(focused.isWhole, `${key} ${i}`).toBe(true)
      }
    }
    expect(count).toBeGreaterThan(3)
  })

  const getScroll = (page: Page) =>
    others(page).evaluate((element) => element.scrollLeft)
  const getCenter = (page: Page) =>
    page.evaluate(() => {
      const { storyMap } = window as unknown as { storyMap: MapLibreMap }
      return storyMap.getCenter().toString()
    })

  /** Drags a finger over the row, from its end to the left */
  async function swipe(page: Page, distance: number) {
    const box = (await others(page).boundingBox())!
    const x = box.x + box.width - 10
    const y = box.y + box.height / 2
    const session = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: x - dx, y }],
      })
    await send('touchStart')
    for (let step = 1; step <= 10; step++) {
      await send('touchMove', (distance * step) / 10)
    }
    await send('touchEnd')
    await session.detach()
  }

  const slides = {
    'a finger': (page: Page) => swipe(page, 200),
    'a wheel': async (page: Page) => {
      await others(page).hover()
      await page.mouse.wheel(200, 0)
    },
  }

  test.describe('under', () => {
    test.use({ hasTouch: true })

    for (const [name, slide] of Object.entries(slides)) {
      test(`${name} slides to its end, without the map or the layer`, async ({
        mount,
        page,
      }) => {
        await mount(story, slidingRow)
        await expect(others(page)).toHaveAttribute('data-more-after', 'true')
        const before = await layer(page).boundingBox()
        await page.waitForFunction(() => 'storyMap' in window)
        const center = await getCenter(page)

        await slide(page)
        await expect.poll(() => getScroll(page)).toBeGreaterThan(0)
        await expect(others(page)).toHaveAttribute('data-more-before', 'true')
        // How often depends on the width of the texts
        await expect(async () => {
          await slide(page)
          await expect(others(page)).not.toHaveAttribute('data-more-after', {
            timeout: 1000,
          })
        }).toPass()

        // Also at its end, where there is nothing left to slide
        await slide(page)
        await page.waitForTimeout(200)
        expect(await getCenter(page)).toBe(center)
        expect(await layer(page).boundingBox()).toEqual(before)
        // The picker of the member steps with a wheel, but not a sideways one
        await expect(
          others(page).getByRole('button', { name: 'member 1 of 50' }),
        ).toBeVisible()
      })
    }
  })

  test('brings a control with the focus into view', async ({ mount, page }) => {
    await mount(story, slidingRow)
    await expect(others(page)).toHaveAttribute('data-more-after', 'true')
    await layer(page).focus()
    for (let i = 0; i < 5; i++) await page.keyboard.press('Tab')
    await expect(locations(page)).toBeFocused()
    await expect(locations(page)).toBeInViewport({ ratio: 1 })
    const box = (await locations(page).boundingBox())!
    const row = (await others(page).boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(row.x + row.width + 1)
  })

  test('has no violations', async ({ mount, page }) => {
    await mount(story, { ...slidingRow, theme: 'dark' })
    await expect(layer(page)).toBeVisible()
    await expectNoViolations(page, map)
  })
})

test('the user setting works at once and keeps the choices', async ({
  mount,
  page,
}) => {
  await mount(story, { ...touch, periods: ['1 hour', '3 hours'] })
  await layer(page).click()
  await sheet(page).getByText('3h', { exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Phone controls: row' }).click()
  await expect(page.getByRole('combobox', { name: 'Accumulation' })).toHaveText(
    '3h',
  )
  await page.getByRole('button', { name: 'Phone controls: button' }).click()
  await expect(layer(page)).toHaveText(/3h/)
})

test('a wide screen has the bar as it was', async ({ mount, page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(story)
  await expect(
    page.getByRole('button', { name: 'Layer information', exact: true }),
  ).toBeVisible()
  await expect(page.locator('.map-controls-bar')).toHaveCount(0)
})

test('a value and the scale stay in view next to unfolded levels on a low map', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 320 })
  await mount('spatialdisplay/SpatialDisplay/Phone', { box: true })
  const plate = page.getByRole('figure', { name: 'Map legend' })
  await plate
    .getByRole('button', { name: 'Show all levels with their names' })
    .click()
  await page
    .getByRole('region', { name: 'Map', exact: true })
    .click({ position: { x: 500, y: 120 } })
  await expect(page.getByTestId('point-value')).toBeVisible()
  const isInView = (selector: string) =>
    plate.evaluate((element, selector) => {
      const part = element.querySelector(selector)!.getBoundingClientRect()
      const { top, bottom } = element.getBoundingClientRect()
      return part.top >= top && part.bottom <= bottom + 1
    }, selector)
  await expect.poll(() => isInView('.point-readout')).toBe(true)
  await expect.poll(() => isInView('.map__colour-bar')).toBe(true)
  // The levels are below them, for who scrolls. On a wider map the legend is
  // beside the slider, where it has more height
  const [bar, key] = await Promise.all([
    plate.locator('.map__colour-bar').boundingBox(),
    plate.getByText('Threshold levels').boundingBox(),
  ])
  expect(key!.y).toBeGreaterThan(bar!.y)
})
