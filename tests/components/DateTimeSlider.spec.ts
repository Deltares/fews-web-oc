import { test, expect, type Locator } from '@playwright/test'
import { expectNoViolations } from './axe'

async function visibleTickLabelBoxes(component: Locator) {
  const labels = component.getByTestId('slider-tick-label')
  const boxes = []
  for (const label of await labels.all()) {
    if (await label.isVisible()) boxes.push((await label.boundingBox())!)
  }
  return boxes
}

for (const story of ['ExtraWide', 'Wide', 'Narrow']) {
  test(`${story}: date labels do not overlap`, async ({ mount }) => {
    const component = await mount(`general/DateTimeSlider/${story}`)

    await component.getByTestId('slider-tick').first().hover()
    const boxes = await visibleTickLabelBoxes(component)
    expect(boxes.length).toBeGreaterThan(1)

    boxes.sort((a, b) => a.x - b.x)
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].x).toBeGreaterThanOrEqual(
        boxes[i - 1].x + boxes[i - 1].width,
      )
    }
  })
}

test('shows more date labels on wider sliders', async ({ mount }) => {
  const counts: number[] = []
  for (const story of ['Narrow', 'Wide', 'ExtraWide']) {
    const component = await mount(`general/DateTimeSlider/${story}`)
    await component.getByTestId('slider-tick').last().hover()
    counts.push((await visibleTickLabelBoxes(component)).length)
  }
  expect(counts[1]).toBeGreaterThan(counts[0])
  expect(counts[2]).toBeGreaterThan(counts[1])
})

test('prefers day boundaries over hours when labels compete', async ({
  mount,
}) => {
  const component = await mount('general/DateTimeSlider/NarrowFromNoon')

  // The thumb covers the first tick
  await component.getByTestId('slider-tick').last().hover()
  const labels = component.getByTestId('slider-tick-label')
  await expect(labels.first()).toBeVisible()

  const texts = (await labels.allTextContents()).map((text) => text.trim())
  expect(texts.length).toBeGreaterThan(1)
  // Day labels are dates, hour labels are times
  for (const text of texts) expect(text).not.toContain(':')
})

test('keeps the thumb label visible while dragging off the thumb', async ({
  mount,
}) => {
  const component = await mount('general/DateTimeSlider/Wide')
  const page = component.page()
  const thumb = component.locator('[data-slot=slider-thumb]')
  const label = component.getByTestId('slider-thumb-label')

  await expect(label).toBeHidden()

  const box = (await thumb.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await expect(label).toBeVisible()

  await page.mouse.down()
  // Drag along the track with the pointer well below the thumb
  await page.mouse.move(x + 100, y + 20, { steps: 10 })
  await expect(label).toBeVisible()

  await page.mouse.up()
  await expect(label).toBeHidden()
})

test('shows the thumb label on keyboard focus', async ({ mount, page }) => {
  const component = await mount('general/DateTimeSlider/Wide')
  const label = component.getByTestId('slider-thumb-label')

  await page.mouse.move(0, 0)
  await component.getByRole('slider', { name: 'Selected time' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(label).toBeVisible()
})

test('has a white thumb in the dark theme', async ({ mount }) => {
  const component = await mount('general/DateTimeSlider/WideDark')
  await expect(component.locator('[data-slot=slider-thumb]')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  )
})

// Checks that a circle fits inside a box with rounded corners
function fitsInRoundedBox(
  circle: { x: number; y: number; r: number },
  box: { x: number; y: number; width: number; height: number },
  radius: { top: number; bottom: number },
) {
  const { x, y, r } = circle
  const left = box.x
  const right = box.x + box.width
  const top = box.y
  const bottom = box.y + box.height
  if (x - r < left || x + r > right || y - r < top || y + r > bottom)
    return false
  const corners = [
    { cx: left + radius.top, cy: top + radius.top, R: radius.top },
    { cx: right - radius.top, cy: top + radius.top, R: radius.top },
    { cx: left + radius.bottom, cy: bottom - radius.bottom, R: radius.bottom },
    { cx: right - radius.bottom, cy: bottom - radius.bottom, R: radius.bottom },
  ]
  return corners.every(({ cx, cy, R }) => {
    const inCornerX = cx < left + R + 0.01 ? x < cx : x > cx
    const inCornerY = cy < top + R + 0.01 ? y < cy : y > cy
    if (!inCornerX || !inCornerY) return true
    return Math.hypot(x - cx, y - cy) + r <= R
  })
}

for (const { story, top, bottom } of [
  { story: 'FloatingDesktop', top: 15, bottom: 15 },
  // The bottom corners are those of the phone screen
  { story: 'Phone', top: 0, bottom: 55 },
]) {
  // The buttons follow the density: 32px compact, 44px touch
  for (const density of ['compact', 'touch']) {
    test(`${story}: buttons and thumb stay inside the rounded corners in ${density}`, async ({
      mount,
      page,
    }) => {
      const component = await mount(`general/DateTimeSlider/${story}`)
      await page
        .locator('html')
        .evaluate((el, name) => (el.dataset.density = name), density)
      const panel = component.getByTestId('floating-panel')
      const box = (await panel.boundingBox())!

      const targets = [
        ...(await panel.locator('[data-name="ui-icon-button"]').all()),
        panel.locator('[data-slot=slider-thumb]'),
      ]
      expect(targets.length).toBeGreaterThan(3)
      for (const target of targets) {
        const b = (await target.boundingBox())!
        const circle = {
          x: b.x + b.width / 2,
          y: b.y + b.height / 2,
          r: Math.max(b.width, b.height) / 2,
        }
        expect(
          fitsInRoundedBox(circle, box, { top, bottom }),
          `${await target.evaluate((el) => el.className)} at ${JSON.stringify(circle)}`,
        ).toBe(true)
      }
    })
  }
}

// Touch screens cannot hover the ticks (#2461)
test.describe('with a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  /** A real finger on the track: touch events through CDP */
  async function touchTrack(component: Locator, fraction: number) {
    const page = component.page()
    const box = (await component
      .locator('[data-slot=slider-track]')
      .boundingBox())!
    const y = box.y + box.height / 2
    const at = (f: number) => ({ x: box.x + f * box.width, y })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [at(fraction)],
    })
    return {
      move: async (to: number) => {
        // Small steps, like a real drag
        for (let i = 1; i <= 10; i++) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [at(fraction + ((to - fraction) * i) / 10)],
          })
        }
      },
      release: async () => {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        })
        await cdp.detach()
      },
    }
  }

  const visibleLabels = (component: Locator) =>
    component.getByTestId('slider-tick-label').filter({ visible: true })

  test('shows the label of the tick under the finger while dragging', async ({
    mount,
  }) => {
    const component = await mount('general/DateTimeSlider/Wide')
    const thumbLabel = component.getByTestId('slider-thumb-label')
    await expect(visibleLabels(component)).toHaveCount(0)

    const finger = await touchTrack(component, 0.2)
    await expect(visibleLabels(component)).toHaveCount(1)
    const first = await visibleLabels(component).textContent()

    await finger.move(0.7)
    // Still a single label, now of the tick near the finger
    await expect(visibleLabels(component)).toHaveCount(1)
    await expect(visibleLabels(component)).not.toHaveText(first!)
    await expect(thumbLabel).toBeVisible()

    // Above the thumb label, not on top of it
    const label = (await visibleLabels(component).boundingBox())!
    const thumb = (await thumbLabel.boundingBox())!
    expect(label.y + label.height).toBeLessThanOrEqual(thumb.y)

    await finger.release()
    await expect(visibleLabels(component)).toHaveCount(0)
    await expect(thumbLabel).toBeHidden()
  })

  test('does not show every tick label after a tap', async ({ mount }) => {
    const component = await mount('general/DateTimeSlider/Wide')
    const finger = await touchTrack(component, 0.5)
    await finger.release()
    await expect(visibleLabels(component)).toHaveCount(0)
    // The tap moved the thumb but did not leave its label on
    await expect(component.getByTestId('slider-thumb-label')).toBeHidden()
  })
})

test('a mouse hovering a tick still shows all tick labels', async ({
  mount,
}) => {
  const component = await mount('general/DateTimeSlider/Wide')
  const labels = component
    .getByTestId('slider-tick-label')
    .filter({ visible: true })
  await expect(labels).toHaveCount(0)
  await component.getByTestId('slider-tick').nth(1).hover()
  expect(await labels.count()).toBeGreaterThan(1)
  await expect(labels).toHaveCount(
    await component.getByTestId('slider-tick-label').count(),
  )
})

test.describe('buttons', () => {
  function dateField(component: Locator) {
    return component.locator('.datetime-slider__datefield')
  }

  test('a narrow slider shows the full date instead of the speed', async ({
    mount,
  }) => {
    const wide = await mount('general/DateTimeSlider/Wide')
    const speed = { name: 'Playback speed' }
    await expect(wide.getByRole('button', speed)).toBeVisible()

    const narrow = await mount('general/DateTimeSlider/Narrow')
    await expect(narrow.getByRole('button', speed)).toHaveCount(0)
    const date = dateField(narrow)
    // The time zone may be left out here, the time may not
    await expect(date).toHaveText(/\d{2}:\d{2} \S+$/)
    const time = date.getByText(/^\d{2}:\d{2}$/)
    await expect(time).toBeInViewport({ ratio: 1 })
    expect(await date.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )
  })

  test('a slider without room leaves out the time zone first', async ({
    mount,
  }) => {
    const component = await mount('general/DateTimeSlider/Narrow')
    const date = dateField(component)
    const day = date.locator('.datetime-slider__date')
    const time = day.locator('+ span')
    const zone = time.locator('+ span')
    await expect(zone).toBeVisible()
    const widths = await date.evaluate((el) => {
      const parts = el.firstElementChild!.children
      const zone = parts[2] as HTMLElement
      return { all: el.getBoundingClientRect().width, zone: zone.offsetWidth }
    })
    const setWidth = (width: number) =>
      date.evaluate((el, width) => {
        el.style.width = `${width}px`
        el.style.flex = 'none'
      }, width)

    await setWidth(widths.all - widths.zone / 2)
    await expect(zone).toBeHidden()
    await expect(time).toBeInViewport({ ratio: 1 })
    expect(await day.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )

    // Even narrower: the date gives way, the time stays
    await setWidth((widths.all - widths.zone) / 2)
    await expect(time).toBeInViewport({ ratio: 1 })
    expect(await day.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
      true,
    )
  })

  test.describe('in a narrow slider', () => {
    // Zones of different widths: CET and CEST
    test.use({ timezoneId: 'Europe/Amsterdam' })

    for (const width of [340, 370, 390]) {
      test(`of ${width}px the date stays in place while stepping`, async ({
        mount,
      }) => {
        const component = await mount(
          'general/DateTimeSlider/NarrowUnevenDates',
        )
        await component.locator('.datetime-slider').evaluate((el, width) => {
          el.parentElement!.style.width = `${width}px`
        }, width)
        const date = dateField(component)
        const next = component.getByRole('button', { name: 'Next time step' })
        // The slider measures its new size after a frame or so, and may then
        // change its font: wait until the zone is shown if, and only if, the
        // widest date leaves room, and nothing moves any more
        let former = ''
        await expect
          .poll(
            async () => {
              const layout = await date.evaluate((el) => {
                const zone = el.firstElementChild!.lastElementChild!
                const room = el.getBoundingClientRect().width
                const needed =
                  el.lastElementChild!.getBoundingClientRect().width
                const isShown = getComputedStyle(zone).visibility === 'visible'
                return isShown === room >= needed - 0.5
                  ? `${room} ${needed} ${isShown}`
                  : ''
              })
              const isStill = layout !== '' && layout === former
              former = layout
              return isStill
            },
            { intervals: [150] },
          )
          .toBe(true)

        const layouts = []
        // Browsers differ in how they shorten September
        const days = [/^9 Jan/, /^10 Jan/, /^30 Sept? /, /^1 Oct/, /^1 Nov/]
        for (const day of days) {
          await expect(date).toHaveText(day)
          layouts.push(
            await date.evaluate((el) => {
              const zone = el.firstElementChild!.lastElementChild!
              const box = el.getBoundingClientRect()
              return {
                date: el
                  .querySelector('.datetime-slider__date')!
                  .getBoundingClientRect().left,
                zone: getComputedStyle(zone).visibility,
                width: Math.round(box.width),
              }
            }),
          )
          await next.click()
        }
        for (const layout of layouts) expect(layout).toEqual(layouts[0])
      })
    }
  })

  test('step with the mouse and the keyboard', async ({ mount }) => {
    const component = await mount('general/DateTimeSlider/Wide')
    const date = dateField(component)
    const start = await date.textContent()
    const next = component.getByRole('button', { name: 'Next time step' })
    const previous = component.getByRole('button', {
      name: 'Previous time step',
    })

    await next.click()
    await expect(date).not.toHaveText(start!)
    await previous.click()
    await expect(date).toHaveText(start!)

    await next.focus()
    await next.press('Enter')
    await expect(date).not.toHaveText(start!)
    await previous.focus()
    await previous.press('Space')
    await expect(date).toHaveText(start!)
  })

  test('play and pause', async ({ mount }) => {
    const component = await mount('general/DateTimeSlider/Wide')
    await component.getByRole('button', { name: 'Play', exact: true }).click()
    const pause = component.getByRole('button', { name: 'Pause' })
    await expect(pause).toBeVisible()
    await pause.click()
    await expect(
      component.getByRole('button', { name: 'Play', exact: true }),
    ).toBeVisible()
  })

  test('toggle following now', async ({ mount }) => {
    const component = await mount('general/DateTimeSlider/Wide')
    const follow = component.getByRole('button', {
      name: 'Follow current time',
    })
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    const primary = await follow.evaluate((el) =>
      getComputedStyle(el).getPropertyValue('--ui-primary').trim(),
    )
    await follow.click()
    await expect(follow).toHaveAttribute('aria-pressed', 'true')
    // In the primary colour while following
    const color = await follow.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = getComputedStyle(el).getPropertyValue('--ui-primary')
      document.body.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    })
    expect(primary).not.toBe('')
    await expect(follow).toHaveCSS('color', color)
  })

  test('choose a playback speed from the menu, with a tooltip', async ({
    mount,
    page,
  }) => {
    const component = await mount('general/DateTimeSlider/Wide')
    const speed = component.getByRole('button', { name: 'Playback speed' })
    await speed.hover()
    await expect(
      page.getByRole('tooltip', { name: 'Playback speed' }),
    ).toBeVisible()
    await speed.click()
    const option = (name: string) =>
      page.getByRole('menuitemradio', { name, exact: true })
    await expect(option('Normal')).toBeChecked()
    await option('2x').click()
    await expect(option('2x')).toBeHidden()
    await speed.click()
    await expect(option('2x')).toBeChecked()
    await expect(option('Normal')).not.toBeChecked()
  })
})

test.describe('slider', () => {
  const slider = (component: Locator) =>
    component.getByRole('slider', { name: 'Selected time' })

  test('arrow keys select a date and stop following now', async ({ mount }) => {
    const component = await mount('general/DateTimeSlider/Stateful')
    const index = component.getByTestId('index')
    await expect(component.getByTestId('following')).toHaveText('true')
    await expect(index).toHaveText('10')

    await slider(component).press('ArrowRight')
    await expect(index).toHaveText('11')
    await expect(component.getByTestId('following')).toHaveText('false')
    await slider(component).press('ArrowLeft')
    await expect(index).toHaveText('10')
    await slider(component).press('End')
    await expect(index).toHaveText('335')
    await slider(component).press('Home')
    await expect(index).toHaveText('0')
  })

  test('announces the date instead of the index', async ({ mount }) => {
    const component = await mount('general/DateTimeSlider/Stateful')
    const date = component.locator('.datetime-slider__datefield')
    await expect(slider(component)).toHaveAttribute(
      'aria-valuetext',
      (await date.textContent())!,
    )
  })

  test('a press on the track selects a date', async ({ mount }) => {
    const component = await mount('general/DateTimeSlider/Stateful')
    const track = component.locator('[data-slot=slider-track]')
    const { width } = (await track.boundingBox())!
    await track.click({ position: { x: width / 2, y: 2 } })
    await expect(component.getByTestId('index')).toHaveText(/^16[78]$/)
    await expect(component.getByTestId('following')).toHaveText('false')
  })

  test('dragging up shows the snapshots', async ({ mount, page }) => {
    const component = await mount('general/DateTimeSlider/Stateful')
    const box = (await component
      .locator('[data-slot=slider-thumb]')
      .boundingBox())!
    await page.mouse.move(box.x + 7, box.y + 7)
    await page.mouse.down()
    await page.mouse.move(box.x + 7, box.y - 10, { steps: 3 })
    await expect(component.getByTestId('snapshots')).toHaveText('false')
    await page.mouse.move(box.x + 7, box.y - 30, { steps: 3 })
    await expect(component.getByTestId('snapshots')).toHaveText('true')
    await page.mouse.up()
  })

  test('renders without dates', async ({ mount, page }) => {
    const errors: Error[] = []
    page.on('pageerror', (error) => errors.push(error))
    const component = await mount('general/DateTimeSlider/NoDates')
    await expect(slider(component)).toHaveValue('0')
    expect(errors).toEqual([])
  })
})

test.describe('a time that was asked for', () => {
  const story = 'general/DateTimeSlider/Requested'
  const at = (hour: number) =>
    new Date(Date.UTC(2026, 11, 25, hour)).toISOString()

  // An hourly and a 6-hourly source, in both orders of arrival
  for (const order of [
    [[6], [6, 1]],
    [[1], [1, 6]],
  ]) {
    test(`is shown whatever answers last, ${order[0]}-hourly first`, async ({
      mount,
    }) => {
      const component = await mount(story, { steps: [] })
      const selected = component.getByTestId('selected')
      await component.update({ steps: order[0] })
      // Of the 6-hourly dates 06:00 is the nearest to 08:00
      await expect(selected).toHaveText(order[0][0] === 6 ? at(6) : at(8))
      await component.update({ steps: order[1] })
      await expect(selected).toHaveText(at(8))
      await expect(component.getByTestId('requested')).toHaveText(at(8))
      await expect(
        component.getByTestId('slider-requested-unavailable'),
      ).toHaveCount(0)
    })
  }

  test('shows the nearest date and says that the time is not available', async ({
    mount,
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    // Vue reports a prop that an element cannot take as a warning
    page.on('console', (message) => errors.push(message.text()))
    const component = await mount(story, { steps: [6] })
    await expect(component.getByTestId('selected')).toHaveText(at(6))
    // What was asked for is kept, for the way back
    await expect(component.getByTestId('requested')).toHaveText(at(8))
    const note = component.getByTestId('slider-requested-unavailable')
    await expect(note).toHaveText(
      /^25 Dec 2026, \d{2}:\d{2} \S+ is not available here$/,
    )
    await expect(note).toHaveRole('status')
    await expect(component.getByRole('slider')).toHaveValue('1')
    // The tooltip with the whole text can be reached with the keyboard
    const button = note.getByRole('button')
    await button.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await expect(
      page.locator('[data-name="ui-tooltip"]', {
        hasText: /^25 Dec 2026, .* is not available here$/,
      }),
    ).toBeVisible()
    expect(errors.filter((text) => /TypeError/.test(text))).toEqual([])
  })

  for (const [requested, index, name] of [
    ['2026-12-20T00:00:00.000Z', '0', 'before the first'],
    ['2026-12-30T00:00:00.000Z', '3', 'after the last'],
  ]) {
    test(`a time ${name} date shows the date at that end, and slider and display agree`, async ({
      mount,
    }) => {
      const component = await mount(story, { steps: [6], requested })
      await expect(component.getByRole('slider')).toHaveValue(index)
      await expect(component.getByTestId('selected')).toHaveText(
        at(Number(index) * 6),
      )
      await expect(component.getByTestId('requested')).toHaveText(requested)
      await expect(
        component.getByTestId('slider-requested-unavailable'),
      ).toBeVisible()
    })
  }

  test('is forgotten when the user chooses a time', async ({ mount }) => {
    const component = await mount(story, { steps: [6] })
    await component.getByRole('button', { name: 'Next time step' }).click()
    await expect(component.getByTestId('selected')).toHaveText(at(12))
    await expect(component.getByTestId('requested')).toHaveText('undefined')
    await expect(
      component.getByTestId('slider-requested-unavailable'),
    ).toHaveCount(0)
    // Dates that arrive later do not move the choice of the user
    await component.update({ steps: [6, 1] })
    await expect(component.getByTestId('selected')).toHaveText(at(12))
  })

  test('stays on the map with autoplay, which does not leave it', async ({
    mount,
  }) => {
    const component = await mount(story, { steps: [], autoPlay: true })
    await component.update({ steps: [1], autoPlay: true })
    const selected = component.getByTestId('selected')
    await expect(selected).toHaveText(at(8))
    await expect(
      component.getByRole('button', { name: 'Play', exact: true }),
    ).toBeVisible()
    await component.page().waitForTimeout(1500)
    await expect(selected).toHaveText(at(8))
    await expect(component.getByTestId('requested')).toHaveText(at(8))
  })

  test('only a choice of the user counts as a change by hand, and forgets the time that was asked for', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { steps: [] })
    const byHand = component.getByTestId('by-hand')
    const requested = component.getByTestId('requested')
    const selected = component.getByTestId('selected')
    const ask = async (hour: number) => {
      await component.update({ steps: [1], requested: at(hour) })
      await expect(selected).toHaveText(at(hour))
      await expect(requested).toHaveText(at(hour))
    }
    // Dates that arrive and a time that is asked for are not by hand
    await ask(8)
    await ask(5)
    await expect(byHand).toHaveText('0')

    // The step buttons
    await component.getByRole('button', { name: 'Next time step' }).click()
    await expect(selected).toHaveText(at(6))
    await expect(requested).toHaveText('undefined')
    await expect(byHand).toHaveText('1')
    await ask(10)
    await component.getByRole('button', { name: 'Previous time step' }).click()
    await expect(selected).toHaveText(at(9))
    await expect(requested).toHaveText('undefined')
    await expect(byHand).toHaveText('2')

    // The slider
    await ask(12)
    await component.getByRole('slider').focus()
    await page.keyboard.press('ArrowRight')
    await expect(selected).toHaveText(at(13))
    await expect(requested).toHaveText('undefined')
    await expect(byHand).toHaveText('3')

    // To play forgets the time; the steps of the animation are not by hand
    await ask(3)
    await component.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(requested).toHaveText('undefined')
    await expect(selected).not.toHaveText(at(3))
    await component.getByRole('button', { name: 'Pause' }).click()
    await expect(byHand).toHaveText('3')

    // To follow the current time forgets it too, and is not a date by hand
    await ask(4)
    await component.getByRole('button', { name: /^Follow/ }).click()
    await expect(requested).toHaveText('undefined')
    await expect(byHand).toHaveText('3')
  })

  test('another time that is asked for moves the slider', async ({ mount }) => {
    const component = await mount(story, { steps: [1] })
    await expect(component.getByRole('slider')).toHaveValue('8')
    await component.update({ steps: [1], requested: at(5) })
    await expect(component.getByRole('slider')).toHaveValue('5')
    await expect(component.getByTestId('selected')).toHaveText(at(5))
    await expect(component.getByTestId('requested')).toHaveText(at(5))
  })

  test('both dates can be read in a slider of 700 px', async ({ mount }) => {
    const component = await mount(story, { steps: [6], width: 700 })
    const note = component.getByTestId('slider-requested-unavailable')
    await expect(note).toBeVisible()
    /** How much of the first `length` characters is cut off, in pixels */
    const cutOff = (selector: string, length: number) =>
      component.locator(selector).evaluate((element, length) => {
        const text = element.firstChild!
        const range = document.createRange()
        range.setStart(text, 0)
        range.setEnd(text, length || text.textContent!.length)
        const { right } = range.getBoundingClientRect()
        return Math.max(right - element.getBoundingClientRect().right, 0)
      }, length)
    // Without the zone: a long one, such as GMT+5:30, can be cut at its end
    const date = /^25 Dec 2026, \d{2}:\d{2}/.exec(await note.innerText())![0]
    expect(
      await cutOff('.datetime-slider__unavailable-text', date.length),
    ).toBe(0)
    // Nor does the note take anything from the date of the slider
    expect(await cutOff('.datetime-slider__date', 0)).toBe(0)
  })

  test('the note gives way in a narrow slider, the buttons stay', async ({
    mount,
  }) => {
    const component = await mount(story, { steps: [6], width: 360 })
    const note = component.getByTestId('slider-requested-unavailable')
    await expect(note).toBeVisible()
    const slider = (await component.locator('.datetime-slider').boundingBox())!
    const next = (await component
      .getByRole('button', { name: 'Next time step' })
      .boundingBox())!
    expect(next.x + next.width).toBeLessThanOrEqual(slider.x + slider.width)
    const box = (await note.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(next.x)
  })

  test('is busy while it plays', async ({ mount }) => {
    const component = await mount(story, { steps: [1] })
    await expect(component.getByTestId('busy')).toHaveText('false')
    await component.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(component.getByTestId('busy')).toHaveText('true')
    await component.getByRole('button', { name: 'Pause' }).click()
    await expect(component.getByTestId('busy')).toHaveText('false')
  })
})

test.describe('autoplay', () => {
  const story = 'general/DateTimeSlider/AutoPlay'

  /** The indices the slider shows, in order, for a while */
  async function watchIndex(component: Locator, milliseconds: number) {
    const slider = component.getByRole('slider')
    const seen: number[] = []
    const end = Date.now() + milliseconds
    while (Date.now() < end) {
      const index = Number(await slider.inputValue())
      if (seen.at(-1) !== index) seen.push(index)
      await component.page().waitForTimeout(30)
    }
    return seen
  }

  test('loops over the last steps of an observation and still follows', async ({
    mount,
  }) => {
    const component = await mount(story, { before: 40, after: 0 })
    const slider = component.getByRole('slider')
    // It opens at the newest
    await expect(slider).toHaveValue('40')
    await expect(component.getByRole('button', { name: 'Pause' })).toBeVisible()
    const seen = await watchIndex(component, 2500)
    expect(Math.min(...seen)).toBe(17)
    await expect(component.getByTestId('following')).toHaveText('true')
    // The button says where the map is, not what it will go back to
    await expect(
      component.getByRole('button', { name: /^Follow/ }),
    ).toHaveAttribute('aria-pressed', 'false')
    await expect(component.getByTestId('rail-loop')).toBeVisible()
  })

  test('loops from now on for a forecast, also after new dates', async ({
    mount,
  }) => {
    const component = await mount(story, { before: 6, after: 6 })
    await expect(component.getByRole('slider')).toHaveValue('6')
    expect(Math.min(...(await watchIndex(component, 1500)))).toBe(6)
    await component.update({ before: 6, after: 8 })
    expect(Math.min(...(await watchIndex(component, 1500)))).toBe(6)
  })

  test('goes over the whole period when that is chosen', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { before: 6, after: 6 })
    await component.getByRole('button', { name: 'Playback options' }).click()
    await page
      .getByRole('menuitemradio', { name: 'Repeat the whole period' })
      .click()
    expect(Math.min(...(await watchIndex(component, 2500)))).toBe(0)
    await expect(component.getByTestId('rail-loop')).toHaveCount(0)
  })

  test('stays where the user stops it, and Follow goes back to now', async ({
    mount,
  }) => {
    const component = await mount(story, { before: 40, after: 0 })
    const slider = component.getByRole('slider')
    await expect(slider).not.toHaveValue('40')
    await component.getByRole('button', { name: 'Pause' }).click()
    await expect(component.getByTestId('following')).toHaveText('false')
    await component.getByRole('button', { name: /^Follow/ }).click()
    await expect(slider).toHaveValue('40')
  })

  test('the follow button stops it at now', async ({ mount }) => {
    const component = await mount(story, { before: 40, after: 0 })
    const slider = component.getByRole('slider')
    await expect(slider).not.toHaveValue('40')
    await component.getByRole('button', { name: /^Follow/ }).click()
    await expect(slider).toHaveValue('40')
    await expect(
      component.getByRole('button', { name: 'Play', exact: true }),
    ).toBeVisible()
    await expect(
      component.getByRole('button', { name: /^Follow/ }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  for (const [from, prop] of [
    ['the address', 'asked'],
    ['the snapshot strip', 'chosen'],
  ]) {
    test(`stops at a time chosen in ${from}`, async ({ mount }) => {
      const props = { before: 40, after: 0 }
      const component = await mount(story, props)
      const slider = component.getByRole('slider')
      await expect(slider).not.toHaveValue('40')
      await component.update({ ...props, [prop]: 5 })
      await expect(slider).toHaveValue('5')
      await component.page().waitForTimeout(500)
      await expect(slider).toHaveValue('5')
      await expect(
        component.getByRole('button', { name: 'Play', exact: true }),
      ).toBeVisible()
    })
  }

  test('stops at the time the back button gives, then follows with one click', async ({
    mount,
  }) => {
    // Back twice: a time asked for, and another one after it
    const props = { before: 40, after: 0 }
    const component = await mount(story, props)
    const slider = component.getByRole('slider')
    const follow = component.getByRole('button', { name: /^Follow/ })
    await expect(slider).not.toHaveValue('40')
    await component.update({ ...props, asked: 5 })
    await component.update({ ...props, asked: 9 })
    await expect(slider).toHaveValue('9')
    await follow.click()
    await expect(slider).toHaveValue('40')
    await expect(component.getByTestId('following')).toHaveText('true')
    await expect(follow).toHaveAttribute('aria-pressed', 'true')
  })

  test('does not say it is following while it plays', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { before: 40, after: 0 })
    await component.getByRole('button', { name: /^Follow/ }).hover()
    // And the key of the button
    await expect(page.getByRole('tooltip')).toHaveText(
      /^Follow current time \(.N.\)$/,
    )
  })

  test('does not start when less motion is asked for', async ({
    mount,
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const component = await mount(story, { before: 40, after: 0 })
    await expect(
      component.getByRole('button', { name: 'Play', exact: true }),
    ).toBeVisible()
    await expect(component.getByRole('slider')).toHaveValue('40')
  })
})

test.describe('marks and data', () => {
  const story = 'general/DateTimeSlider/Marks'

  test('marks now and T0 by step, with text', async ({ mount }) => {
    const component = await mount(story, { width: 900 })
    const track = (await component
      .locator('[data-slot=slider-track]')
      .boundingBox())!
    const x = async (testId: string) =>
      (await component.getByTestId(testId).boundingBox())!.x - track.x
    await expect(component.getByTestId('rail-now')).toHaveText('Now')
    await expect(component.getByTestId('rail-run')).toHaveText('T0')
    // Now is between step 6 and 7 of 24, T0 at step 2
    expect(await x('rail-now')).toBeGreaterThan((track.width * 6) / 24)
    expect(await x('rail-now')).toBeLessThan((track.width * 7) / 24 + 2)
    expect(
      Math.abs((await x('rail-run')) - (track.width * 2) / 24),
    ).toBeLessThan(3)
    await expect(component.getByTestId('rail-future')).toBeVisible()
  })

  test('keeps the labels of now and T0 apart when they are close', async ({
    mount,
  }) => {
    const component = await mount(story, { width: 390, runHour: 6 })
    const run = (await component.getByTestId('rail-run').boundingBox())!
    const now = (await component.getByTestId('rail-now').boundingBox())!
    expect(run.x + run.width).toBeLessThanOrEqual(now.x)
  })

  for (const [locale, now] of [
    ['en-GB', 'Now'],
    ['de', 'Jetzt'],
  ]) {
    test(`the labels are 12 px and whole in their row, ${locale}`, async ({
      mount,
    }) => {
      for (const width of [320, 390, 1366]) {
        // T0 before, at and after now, with the thumb at step 6
        for (const runHour of [2, 5, 6, 8]) {
          const message = `${width} px, T0 at ${runHour}`
          const component = await mount(story, {
            width,
            runHour,
            nowHour: 6,
            locale,
          })
          const label = component.getByTestId('rail-now')
          await expect(label, message).toHaveText(now)
          await expect(label).toHaveCSS('font-size', '12px')
          const found = await component.evaluate((root) => {
            const rect = (selector: string) =>
              root.querySelector(selector)!.getBoundingClientRect()
            const labels = [
              ...root.querySelectorAll('.slider-rail__label'),
            ].map((element) => element.getBoundingClientRect())
            const [first, second] = [...labels].sort((a, b) => a.x - b.x)
            const rail = rect('.slider-rail')
            const thumb = rect('[data-slot=slider-thumb]')
            return {
              heights: labels.map(({ height }) => height),
              isInside: labels.every(
                ({ left, right }) =>
                  left >= rail.left - 1 && right <= rail.right + 1,
              ),
              // Without the padding of 2 px on both sides
              areApart: !second || first.right - 2 < second.left + 2,
              isClearOfThumb: labels.every(({ bottom }) => bottom <= thumb.top),
            }
          })
          expect(found, message).toEqual({
            heights: found.heights.map(() => 14),
            isInside: true,
            areApart: true,
            isClearOfThumb: true,
          })
        }
      }
    })
  }

  test('points past the end when now is after the last step', async ({
    mount,
  }) => {
    const component = await mount(story, { width: 600, nowHour: 40 })
    await expect(component.getByTestId('rail-now')).toHaveText('Now →')
    await expect(component.getByTestId('rail-future')).toHaveCount(0)
  })

  test('points before the start for a run from before the dates', async ({
    mount,
  }) => {
    const component = await mount(story, { width: 600, runHour: -0.9 })
    await expect(component.getByTestId('rail-run')).toHaveText('← T0')
    await expect(component.locator('.slider-rail__line--run')).toHaveCount(0)
  })

  test.describe('on the narrowest phone', () => {
    test.use({
      hasTouch: true,
      isMobile: true,
      timezoneId: 'Europe/Amsterdam',
    })

    test('keeps the time zone without the year', async ({ mount }) => {
      const component = await mount(story, { width: 320, thisYear: true })
      await expect(
        component.locator('.datetime-slider__date-time > :last-child'),
      ).toBeVisible()
    })
  })

  test('keeps the loop length beside the arrow past the end', async ({
    mount,
  }) => {
    const component = await mount('general/DateTimeSlider/AutoPlay', {
      before: 400,
      after: 0,
      width: 390,
      playInterval: 60_000,
    })
    await expect(component.getByTestId('rail-loop-length')).toBeVisible()
  })

  test('the data text shortens, then goes, before the date or buttons', async ({
    mount,
  }) => {
    const component = await mount(story, { width: 1000 })
    const info = component.getByTestId('data-info')
    await expect(info).toHaveText('Forecast · T0 26 Dec 19:00 · 14 h old')
    await component.update({ width: 560 })
    await expect(info).toHaveText('T0 19:00 · 14 h')
    await component.update({ width: 390 })
    await expect(info).toHaveCount(0)
    for (const name of ['Previous time step', 'Play', 'Next time step']) {
      await expect(
        component.getByRole('button', { name, exact: true }),
      ).toBeVisible()
    }
  })

  test('a narrow slider gives up the year before the zone', async ({
    mount,
  }) => {
    const component = await mount(story, { width: 600, thisYear: true })
    const date = component.locator('.datetime-slider__date')
    const zone = component.locator('.datetime-slider__date-time > :last-child')
    const year = String(new Date().getFullYear())
    await expect(date).toContainText(year)
    // Narrower until the year goes: the zone is still there then
    let width = 600
    while ((await date.textContent())?.includes(year) && width > 250) {
      width -= 5
      await component.update({ width, thisYear: true })
      await component.page().waitForTimeout(50)
    }
    await expect(date).not.toContainText(year)
    await expect(zone).toBeVisible()
  })

  test('the label of the thumb stays inside the slider', async ({ mount }) => {
    const component = await mount(story, { width: 600 })
    await component.locator('[data-slot=slider-thumb]').hover()
    const label = component.getByTestId('slider-thumb-label')
    await expect(label).toBeVisible()
    const top = (await component.locator('.datetime-slider').boundingBox())!.y
    expect((await label.boundingBox())!.y).toBeGreaterThan(top)
  })

  test('the colour strip says what it shows', async ({ mount }) => {
    const component = await mount(story, { width: 900 })
    const strip = component.getByRole('img', {
      name: /^Highest value in the whole layer, all members at .*: 6 mm$/,
    })
    await expect(strip).toBeVisible()
    const box = (await strip.boundingBox())!
    await strip.hover({ position: { x: (box.width * 10) / 24, y: 2 } })
    await expect(strip.locator('title')).toHaveText(/: 10 mm$/)
    await expect(strip.locator('rect')).toHaveCount(25)
  })
})

test('a narrow slider chooses what repeats on the rail', async ({ mount }) => {
  const component = await mount('general/DateTimeSlider/AutoPlay', {
    before: 40,
    after: 0,
    width: 390,
  })
  await expect(
    component.getByRole('button', { name: 'Playback options' }),
  ).toHaveCount(0)
  const whole = component.getByRole('button', {
    name: 'Repeat the whole period',
  })
  await expect(whole).toHaveText('↻ 23 h')
  await expect(whole).toHaveAttribute('aria-pressed', 'false')
  await whole.click()
  await expect(whole).toHaveText('↻ 40 h')
  await expect(whole).toHaveAttribute('aria-pressed', 'true')
})

test('autoplay starts at now again on another map', async ({ mount }) => {
  // Slow enough to see where it starts
  const props = { after: 0, playInterval: 700 }
  const component = await mount('general/DateTimeSlider/AutoPlay', {
    ...props,
    before: 40,
  })
  const slider = component.getByRole('slider')
  await expect(slider).not.toHaveValue('40')
  await component.update({ ...props, before: 60, mapKey: 'other' })
  await expect(slider).toHaveValue('60')
  await expect(component.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test.describe('the difference of the shown step with now', () => {
  const story = 'general/DateTimeSlider/FollowingNow'
  test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' })

  test('is after the date, with now in its tooltip', async ({
    mount,
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-27T08:32:00Z') })
    const component = await mount(story)
    const offset = component.getByTestId('slider-now-offset')
    await expect(offset).toHaveText('(+28 min)')
    await expect(component.locator('.datetime-slider__date-time')).toHaveText(
      '27 Dec 2026, 10:00 CET',
    )
    await offset.click()
    await expect(
      page.getByRole('tooltip', {
        name: 'Nearest time step to now, 09:32 CET',
      }),
    ).toBeVisible()
  })

  test('goes on with time, and nothing else moves', async ({ mount, page }) => {
    await page.clock.install({ time: new Date('2026-12-27T08:50:00Z') })
    const component = await mount(story, {
      now: '2026-12-27T08:50:00.000Z',
      withDataInfo: true,
    })
    const offset = component.getByTestId('slider-now-offset')
    const info = component.getByTestId('data-info')
    const play = component.getByRole('button', { name: 'Play', exact: true })
    await expect(offset).toHaveText('(+10 min)')
    const places = async () => [
      (await info.boundingBox())!.x,
      (await play.boundingBox())!.x,
    ]
    const before = await places()

    // Within a tenth of the step it is quiet, and keeps its room
    await page.clock.runFor(6 * 60_000)
    await expect(offset).toHaveCount(0)
    expect(await places()).toEqual(before)

    // Twenty minutes later the same step is before now
    await page.clock.runFor(24 * 60_000)
    await expect(component.getByTestId('selected')).toHaveText(
      '2026-12-27T09:00:00.000Z',
    )
    await expect(offset).toHaveText('(-20 min)')
    expect(await places()).toEqual(before)
  })

  test('is quiet for a radar until its pictures run behind', async ({
    mount,
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-27T08:28:00Z') })
    // Pictures of every 5 minutes, up to 08:30
    const component = await mount(story, {
      now: '2026-12-27T08:28:00.000Z',
      stepMinutes: 5,
      until: '2026-12-27T08:30:00.000Z',
      withDataInfo: true,
    })
    const offset = component.getByTestId('slider-now-offset')
    const info = component.getByTestId('data-info')
    await expect(component.getByTestId('selected')).toHaveText(
      '2026-12-27T08:30:00.000Z',
    )
    await expect(offset).toHaveCount(0)
    const before = (await info.boundingBox())!.x

    // No newer picture comes: first still quiet, then not
    await page.clock.runFor(6 * 60_000)
    await expect(offset).toHaveCount(0)
    expect((await info.boundingBox())!.x).toBe(before)
    await page.clock.runFor(8 * 60_000)
    await expect(offset).toHaveText('(-12 min)')
    expect((await info.boundingBox())!.x).toBe(before)
  })

  test('takes the next step within half a minute', async ({ mount, page }) => {
    await page.clock.install({ time: new Date('2026-12-27T08:29:40Z') })
    const component = await mount(story, { now: '2026-12-27T08:29:40.000Z' })
    const selected = component.getByTestId('selected')
    await expect(selected).toHaveText('2026-12-27T08:00:00.000Z')
    await page.clock.runFor(30_000)
    await expect(selected).toHaveText('2026-12-27T09:00:00.000Z')
  })

  test('is not of picture B, and nothing moves', async ({ mount }) => {
    const component = await mount(story, { withDataInfo: true })
    const offset = component.getByTestId('slider-now-offset')
    const info = component.getByTestId('data-info')
    await expect(offset).toBeVisible()
    const before = (await info.boundingBox())!.x

    await component.update({ withDataInfo: true, isOtherShown: true })
    await expect(offset).toHaveCount(0)
    await expect(component).not.toContainText('Nearest time step')
    // The mark "A" comes before the date, and takes the same room in both
    await component.update({ withDataInfo: true, isOtherShown: false })
    await expect(offset).toBeVisible()
    expect((await info.boundingBox())!.x).toBe(before)
  })

  test('is not there when the user chooses a time, or FEWS specifies one', async ({
    mount,
  }) => {
    const component = await mount(story, {
      specified: '2026-12-27T08:32:00.000Z',
    })
    await expect(component.getByTestId('selected')).toHaveText(
      '2026-12-27T09:00:00.000Z',
    )
    await expect(component.getByTestId('slider-now-offset')).toHaveCount(0)
    await component.update({ specified: '' })
    await component
      .getByRole('button', { name: 'Next time step', exact: true })
      .click()
    await expect(component.getByTestId('slider-now-offset')).toHaveCount(0)
  })

  test('gives way before what the data is, and stays for a screen reader', async ({
    mount,
  }) => {
    const component = await mount(story, { width: 900, withDataInfo: true })
    const offset = component.getByTestId('slider-now-offset')
    const info = component.getByTestId('data-info')
    await expect(offset).toBeVisible()
    await expect(info).toHaveText('Forecast · T0 26 Dec 19:00 · 14 h old')

    await component.update({ width: 640, withDataInfo: true })
    await expect(offset).toHaveCount(0)
    await expect(info).toHaveText('Forecast · T0 26 Dec 19:00 · 14 h old')
    await expect(component).toContainText(
      /\(\+28 min\) Nearest time step to now, 09:32 CET/,
    )
  })

  test('has no accessibility violations', async ({ mount, page }) => {
    const component = await mount(story, { theme: 'dark' })
    await expect(component.getByTestId('slider-now-offset')).toBeVisible()
    await expectNoViolations(page)
  })
})

test.describe('what is a chosen time', () => {
  const story = 'general/DateTimeSlider/Choosing'
  const at = (hour: number) =>
    new Date(Date.UTC(2026, 11, 25, hour)).toISOString()
  const controls = (component: Locator) => ({
    follow: component.getByRole('button', { name: /^Follow/ }),
    play: component.getByRole('button', { name: 'Play', exact: true }),
    pause: component.getByRole('button', { name: 'Pause' }),
    next: component.getByRole('button', { name: 'Next time step' }),
    selected: component.getByTestId('selected'),
    busy: component.getByTestId('busy'),
    held: component.getByTestId('held'),
    abandoned: component.getByTestId('abandoned'),
    byHand: component.getByTestId('by-hand'),
  })

  test('following off stays at the last step there has been, which is not a choice', async ({
    mount,
  }) => {
    const component = await mount(story)
    const { follow, next, selected, held, byHand } = controls(component)
    // Following shows the nearest step, which is yet to come
    await expect(selected).toHaveText(at(11))

    await follow.click()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    await expect(selected).toHaveText(at(10))
    await expect(held).toHaveText('true')
    // The date changed by what the user did
    await expect(byHand).toHaveText('1')
    await expect(
      component.getByTestId('slider-requested-unavailable'),
    ).toHaveCount(0)

    await follow.click()
    await expect(selected).toHaveText(at(11))
    await follow.click()
    await next.click()
    await expect(selected).toHaveText(at(11))
    await expect(held).toHaveText('false')
  })

  test('following off before the first step shows the first', async ({
    mount,
  }) => {
    const component = await mount(story, { now: '2026-12-24T00:00:00.000Z' })
    const { follow, selected, held } = controls(component)
    await expect(selected).toHaveText(at(0))
    await follow.click()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    await expect(selected).toHaveText(at(0))
    await expect(held).toHaveText('true')
  })

  test('a slider that goes while it plays says that playing was abandoned', async ({
    mount,
  }) => {
    const component = await mount(story)
    const { play, selected, busy, abandoned } = controls(component)
    await play.click()
    await expect(busy).toHaveText('true')
    await expect(selected).not.toHaveText(at(11))
    await component.update({ isRemoved: true })
    await expect(abandoned).toHaveText('1')
    await expect(busy).toHaveText('false')
    // It does not play on without a slider
    const last = await selected.textContent()
    await component.page().waitForTimeout(500)
    await expect(selected).toHaveText(last!)
  })

  test('nothing is abandoned after a pause, or while it plays by itself', async ({
    mount,
  }) => {
    const component = await mount(story)
    const { play, pause, held, busy, abandoned } = controls(component)
    await play.click()
    await pause.click()
    await expect(busy).toHaveText('false')
    await expect(held).toHaveText('false')
    // Autoplay is only for a slider that follows now
    await component.getByRole('button', { name: /^Follow/ }).click()
    await component.update({ isRemoved: true })
    await expect(abandoned).toHaveText('0')

    await component.update({ isRemoved: false, autoPlay: true })
    await expect(pause).toBeVisible()
    await component.update({ isRemoved: true, autoPlay: true })
    await expect(abandoned).toHaveText('0')
  })

  test('waiting for the picture before it plays is playing', async ({
    mount,
  }) => {
    const component = await mount(story, { isLoading: true })
    const { play, pause, selected, busy } = controls(component)
    await play.click()
    await expect(busy).toHaveText('true')
    await pause.click()
    await expect(busy).toHaveText('false')
    // The picture has come: nothing starts
    await component.update({ isLoading: false })
    await component.page().waitForTimeout(500)
    await expect(selected).toHaveText(at(11))
    await expect(play).toBeVisible()
  })

  for (const { key, button, now, hour } of [
    { key: 'j', button: 'Previous time step', now: at(0), hour: 0 },
    { key: 'l', button: 'Next time step', now: at(23), hour: 23 },
  ]) {
    test(`${key} with no step to go to changes nothing`, async ({
      mount,
      page,
    }) => {
      const component = await mount(story, { now })
      const { follow, selected, held, byHand } = controls(component)
      await expect(selected).toHaveText(at(hour))

      await page.keyboard.press(key)
      await component.getByRole('button', { name: button }).click()
      await expect(follow).toHaveAttribute('aria-pressed', 'true')
      await expect(component.getByTestId('following')).toHaveText('true')
      await expect(selected).toHaveText(at(hour))
      await expect(held).toHaveText('false')
      await expect(byHand).toHaveText('0')
    })

    test(`${key} with no step to go to stops playing`, async ({
      mount,
      page,
    }) => {
      // Waiting for the picture it is playing, and stays at this step
      const component = await mount(story, { now, isLoading: true })
      const { play, pause, selected, busy } = controls(component)
      const stops = [
        () => page.keyboard.press(key),
        () => component.getByRole('button', { name: button }).click(),
      ]
      for (const stop of stops) {
        await play.click()
        await expect(pause).toBeVisible()
        await stop()
        await expect(play).toBeVisible()
        await expect(busy).toHaveText('false')
        await expect(selected).toHaveText(at(hour))
      }
    })
  }
})
