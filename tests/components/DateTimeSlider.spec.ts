import { test, expect, type Locator } from '@playwright/test'

async function visibleTickLabelBoxes(component: Locator) {
  const labels = component.locator('.v-slider-track__tick-label')
  const boxes = []
  for (const label of await labels.all()) {
    if (await label.isVisible()) boxes.push((await label.boundingBox())!)
  }
  return boxes
}

for (const story of ['ExtraWide', 'Wide', 'Narrow']) {
  test(`${story}: date labels do not overlap`, async ({ mount }) => {
    const component = await mount(`general/DateTimeSlider/${story}`)

    await component.locator('.v-slider-track__tick').first().hover()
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
    await component.locator('.v-slider-track__tick').last().hover()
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
  await component.locator('.v-slider-track__tick').last().hover()
  const labels = component.locator('.v-slider-track__tick-label')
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
  const thumb = component.locator('.v-slider-thumb')
  const label = component.locator('.web-oc-slider-chip--arrow-down')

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
  const label = component.locator('.web-oc-slider-chip--arrow-down')

  await page.mouse.move(0, 0)
  await component.locator('.v-slider-thumb').focus()
  await page.keyboard.press('ArrowRight')
  await expect(label).toBeVisible()
})

test('has a white thumb in the dark theme', async ({ mount }) => {
  const component = await mount('general/DateTimeSlider/WideDark')
  await expect(component.locator('.v-slider-thumb__surface')).toHaveCSS(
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
        panel.locator('.v-slider-thumb__surface'),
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
    const box = (await component.locator('.v-slider-track').boundingBox())!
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
    component.locator('.v-slider-track__tick-label').filter({ visible: true })

  test('shows the label of the tick under the finger while dragging', async ({
    mount,
  }) => {
    const component = await mount('general/DateTimeSlider/Wide')
    const thumbLabel = component.locator('.web-oc-slider-chip--arrow-down')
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
    await expect(
      component.locator('.web-oc-slider-chip--arrow-down'),
    ).toBeHidden()
  })
})

test('a mouse hovering a tick still shows all tick labels', async ({
  mount,
}) => {
  const component = await mount('general/DateTimeSlider/Wide')
  const labels = component
    .locator('.v-slider-track__tick-label')
    .filter({ visible: true })
  await expect(labels).toHaveCount(0)
  await component.locator('.v-slider-track__tick').nth(1).hover()
  expect(await labels.count()).toBeGreaterThan(1)
  await expect(labels).toHaveCount(
    await component.locator('.v-slider-track__tick-label').count(),
  )
})

test.describe('buttons', () => {
  function dateField(component: Locator) {
    return component.locator('.datetime-slider__datefield')
  }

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
    const option = page.locator('.v-list-item').filter({ hasText: '2x' })
    await expect(option.first()).toBeVisible()
    await option.first().click()
    await expect(option.first()).toBeHidden()
    await speed.click()
    await expect(
      page.locator('.v-list-item--active').filter({ hasText: '2x' }),
    ).toBeVisible()
  })
})
