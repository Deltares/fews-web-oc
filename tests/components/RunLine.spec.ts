import { test, expect } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'timeseries/RunLine/Line'
const shots = process.env.RUN_LINE_SHOTS

test('says which run is shown, its T0, age and that it is current', async ({
  mount,
}) => {
  const component = await mount(story)
  const line = component.getByTestId('run-line')
  await expect(line.getByTestId('run-line-entry')).toHaveCount(1)
  // A name for the line, for someone who cannot see where it is
  await expect(line).toContainText('Forecast runs')
  await expect(line).toContainText('Coastal model')
  await expect(line.getByTestId('run-line-t0')).toHaveText(
    /^T0 24 Dec 2026, \d\d:00 \S+$/,
  )
  await expect(line.getByTestId('run-line-age')).toHaveText('18 h old')
  await expect(line.getByTestId('run-line-status')).toHaveText('Current')
  // One run needs no index and no list of runs
  await expect(line).not.toContainText('[1]')
  await expect(line.getByRole('button')).toHaveCount(0)
  if (shots) await component.screenshot({ path: `${shots}/single.png` })
})

test('a non-current run stands out by text and icon', async ({ mount }) => {
  const component = await mount(story, { case: 'nonCurrent' })
  const status = component.getByTestId('run-line-status')
  await expect(status).toHaveText('Non-current')
  await expect(status.locator('[data-name="ui-icon"]')).toHaveClass(
    /mdi-alert-outline/,
  )
  const weight = await status.evaluate((el) => getComputedStyle(el).fontWeight)
  expect(Number(weight)).toBeGreaterThanOrEqual(600)
})

test('without a known task run there is no status', async ({ mount }) => {
  const component = await mount(story, { case: 'unknown' })
  await expect(component.getByTestId('run-line')).toContainText(
    'CoastalForecast',
  )
  await expect(component.getByTestId('run-line-age')).toBeVisible()
  await expect(component.getByTestId('run-line-status')).toHaveCount(0)
})

test('several runs: the newest and the oldest, the rest in a list', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { case: 'many', width: '1200px' })
  const line = component.getByTestId('run-line')
  const entries = line.locator(
    '> div > [data-run-text] > [data-testid="run-line-entry"]',
  )
  await expect(entries).toHaveCount(2)
  await expect(entries.nth(0)).toContainText('[1]')
  await expect(entries.nth(0)).toContainText('Current')
  await expect(entries.nth(1)).toContainText('[2]')
  await expect(entries.nth(1)).toContainText('Non-current')
  await expect(entries.nth(1)).toContainText('5 d old')
  if (shots) await component.screenshot({ path: `${shots}/many.png` })

  const more = line.getByRole('button', { name: '+2 runs' })
  await more.click()
  const list = page.getByRole('dialog', { name: 'Runs in this display' })
  await expect(list.getByRole('listitem')).toHaveCount(4)
  await expect(list.getByRole('listitem')).toContainText([
    '[1]',
    '[2]',
    '[3]',
    '[4]',
  ])
  if (shots) await page.screenshot({ path: `${shots}/many-open.png` })
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(more).toBeFocused()
})

test('two runs fit in a wide window without a list', async ({ mount }) => {
  const component = await mount(story, { case: 'two', width: '1200px' })
  const line = component.getByTestId('run-line')
  await expect(line.getByTestId('run-line-entry')).toHaveCount(2)
  await expect(line.getByRole('button')).toHaveCount(0)
})

test('less room: the oldest run keeps its age and status in the line', async ({
  mount,
}) => {
  const component = await mount(story, { case: 'two', width: '800px' })
  const line = component.getByTestId('run-line')
  await expect(line.getByTestId('run-line-entry')).toHaveCount(1)
  const short = line.getByTestId('run-line-entry-short')
  await expect(short).toBeVisible()
  await expect(short).toHaveText(/^\s*\[2\]\s*·\s*30 h old\s*·\s*Non-current$/)
  await expect(
    short.getByTestId('run-line-status').locator('[data-name="ui-icon"]'),
  ).toHaveClass(/mdi-alert-outline/)
  // Name and T0 of that run are a hover away
  await expect(short).toHaveAttribute('title', /Coastal model · T0 23 Dec/)
  await expect(line.getByRole('button')).toHaveCount(0)
  // In one line and not cut off
  const box = (await line.boundingBox())!
  const shortBox = (await short.boundingBox())!
  expect(shortBox.x + shortBox.width).toBeLessThanOrEqual(box.x + box.width)
  expect(box.height).toBeLessThanOrEqual(36)
  if (shots) await component.screenshot({ path: `${shots}/two-short.png` })
})

test('less room, more runs: a non-current run in the list is said on its button', async ({
  mount,
}) => {
  const component = await mount(story, { case: 'many', width: '900px' })
  const line = component.getByTestId('run-line')
  await expect(line.getByTestId('run-line-entry-short')).toHaveText(
    /^\s*\[2\]\s*·\s*5 d old\s*·\s*Non-current$/,
  )
  const more = line.getByTestId('run-line-more')
  // Only the text for this width
  await expect(more).toHaveText(/^\+2 runs\s*Non-current$/, {
    useInnerText: true,
  })
  await expect(
    more
      .getByTestId('run-line-warning')
      .locator('[data-name="ui-icon"]:visible'),
  ).toHaveClass(/mdi-alert-outline/)
  if (shots) await component.screenshot({ path: `${shots}/many-short.png` })

  const current = await mount(story, { case: 'manyCurrent', width: '900px' })
  const button = current.getByTestId('run-line-more')
  await expect(button).toHaveText('+1 run', { useInnerText: true })
  await expect(button.getByTestId('run-line-warning')).toHaveCount(0)
})

test('the list of runs stays open when a minute passes and series are loaded again', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { case: 'two', width: '570px' })
  const line = component.getByTestId('run-line')
  const more = line.getByTestId('run-line-more')
  await more.focus()
  await more.press('Enter')
  const list = page.getByRole('dialog', { name: 'Runs in this display' })
  await expect(list).toBeVisible()
  await page.evaluate(() => {
    const active = document.activeElement
    ;(globalThis as { runLineFocus?: Element | null }).runLineFocus = active
  })
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
    'BODY',
  )

  for (const minute of [1, 2]) {
    await page.evaluate(() =>
      globalThis.dispatchEvent(new CustomEvent('run-line-story-tick')),
    )
    await expect(component.getByTestId('minutes')).toHaveText(String(minute))
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(resolve)),
    )
    await expect(list).toBeVisible()
    // The same button, and focus where it was
    expect(
      await page.evaluate(
        () =>
          document.activeElement ===
          (globalThis as { runLineFocus?: Element | null }).runLineFocus,
      ),
    ).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(more).toBeFocused()

  // With room for both runs the button goes; focus stays in the line
  await more.press('Enter')
  await expect(list).toBeVisible()
  await component
    .getByTestId('width')
    .evaluate((element) => (element.style.width = '1200px'))
  await expect(line.getByTestId('run-line-entry')).toHaveCount(2)
  await expect(more).toHaveCount(0)
  await expect(list).toBeHidden()
  await expect
    .poll(() =>
      page.evaluate(() =>
        document
          .querySelector('[data-testid="run-line"]')
          ?.contains(document.activeElement),
      ),
    )
    .toBe(true)
})

test('shows less when the texts get wider at the same width', async ({
  mount,
}) => {
  const component = await mount(story, { case: 'two', width: '1000px' })
  const line = component.getByTestId('run-line')
  await expect(line.getByTestId('run-line-entry')).toHaveCount(2)
  // Larger controls and text, as with another density or a font that
  // arrives late; the line keeps its width
  await component
    .getByTestId('ui-frame')
    .evaluate((element) => element.setAttribute('data-density', 'touch'))
  await expect(line.getByTestId('run-line-entry')).toHaveCount(1)
  await expect(line.getByTestId('run-line-entry-short')).toBeVisible()
  const cutOff = await line.evaluate((element) =>
    [...element.querySelectorAll('[data-run-entry]')]
      .filter((entry) => !entry.closest('[inert]'))
      .some((entry) => entry.scrollWidth > entry.clientWidth),
  )
  expect(cutOff).toBe(false)

  await component
    .getByTestId('ui-frame')
    .evaluate((element) => element.setAttribute('data-density', 'compact'))
  await expect(line.getByTestId('run-line-entry')).toHaveCount(2)
})

test('one run of a display with more runs keeps its index', async ({
  mount,
}) => {
  const component = await mount(story, { case: 'single', severalRuns: true })
  await expect(component.getByTestId('run-line-entry')).toHaveText(
    /^\s*\[1\]\s*Coastal model/,
  )
  const alone = await mount(story, { case: 'single' })
  await expect(alone.getByTestId('run-line-entry')).toHaveText(/^Coastal model/)
})

test('a short entry of a run without index says its T0', async ({ mount }) => {
  const component = await mount(story, { case: 'twoNoIndex', width: '800px' })
  const short = component.getByTestId('run-line-entry-short')
  await expect(short).toHaveText(
    /^\s*T0 23 Dec, \d\d:00 \S+\s*·\s*30 h old\s*·\s*Non-current$/,
  )
  const line = (await component.getByTestId('run-line').boundingBox())!
  const box = (await short.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(line.x + line.width)
  expect(line.height).toBeLessThanOrEqual(36)
})

test('no room for a second run: its button says that it is non-current', async ({
  mount,
}) => {
  const component = await mount(story, { case: 'two', width: '570px' })
  const line = component.getByTestId('run-line')
  await expect(line.getByTestId('run-line-entry').nth(0)).toContainText(
    'Current',
  )
  await expect(line.getByTestId('run-line-entry-short')).toHaveCount(0)
  const more = line.getByTestId('run-line-more')
  await expect(more).toBeVisible()
  await expect(more).toHaveText(/^\+1 run\s*Non-current$/)
  const warning = more.getByTestId('run-line-warning')
  await expect(warning.locator('[data-name="ui-icon"]')).toBeVisible()
  await expect(warning.getByText('Non-current')).toBeInViewport()
  const box = (await line.boundingBox())!
  const moreBox = (await more.boundingBox())!
  expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(box.x + box.width)
  if (shots) await component.screenshot({ path: `${shots}/two-narrow.png` })

  // All runs current: nothing to warn about
  const current = await mount(story, { case: 'twoCurrent', width: '520px' })
  const button = current.getByTestId('run-line-more')
  await expect(button).toHaveText('+1 run')
  await expect(button.getByTestId('run-line-warning')).toHaveCount(0)
})

test('a narrow window shows one run and keeps the age', async ({ mount }) => {
  const component = await mount(story, {
    case: 'many',
    width: '420px',
    newerRun: true,
  })
  const line = component.getByTestId('run-line')
  const entries = line.locator(
    '> div > [data-run-text] > [data-testid="run-line-entry"]',
  )
  await expect(entries).toHaveCount(1)
  await expect(entries.nth(0)).toBeVisible()
  // The second run moved to the list
  await expect(line.getByRole('button', { name: '+3 runs' })).toBeVisible()

  const box = (await line.boundingBox())!
  const age = entries.nth(0).getByTestId('run-line-age')
  await expect(age).toHaveText('18 h old')
  // Nothing is cut off or on top of something else
  const parts = [
    entries.nth(0).getByTestId('run-line-t0'),
    age,
    entries.nth(0).getByTestId('run-line-status').locator('i'),
    line.getByTestId('run-line-more'),
    line.getByRole('button', { name: 'Newer run in progress' }),
  ]
  let right = box.x
  for (const part of parts) {
    const partBox = (await part.boundingBox())!
    expect(partBox.x).toBeGreaterThanOrEqual(right - 0.5)
    right = partBox.x + partBox.width
  }
  expect(right).toBeLessThanOrEqual(box.x + box.width)
  expect(await age.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  // The status keeps its icon and its name, the link its name
  await expect(entries.nth(0).getByTestId('run-line-status')).toHaveText(
    'Current',
  )
  const newer = line.getByRole('button', { name: 'Newer run in progress' })
  const link = (await newer.boundingBox())!
  expect(link.x + link.width).toBeLessThanOrEqual(box.x + box.width + 1)
  // One line: no wrapping
  expect(box.height).toBeLessThanOrEqual(36)
  if (shots) await component.screenshot({ path: `${shots}/narrow.png` })
})

test('T0 goes without its year before the line takes a second row', async ({
  mount,
}) => {
  // A panel of a dashboard on a phone of 390 px
  const props = { newerRun: true, density: 'touch', width: '365px' }
  const component = await mount(story, props)
  const t0 = component.getByTestId('run-line-t0')
  await expect(t0).toHaveText(/^T0 24 Dec, \d\d:00 \S+$/)
  // The whole of it is a hover away
  await expect(component.getByTestId('run-line-entry')).toHaveAttribute(
    'title',
    /^Coastal model · T0 24 Dec 2026, /,
  )
  const line = (await component.getByTestId('run-line').boundingBox())!
  expect(line.height).toBeLessThan(50)

  // With room it is there
  const wide = await mount(story, { ...props, width: '900px' })
  await expect(wide.getByTestId('run-line-t0')).toHaveText(/ 2026, /)
})

test('a long name is cut off, not T0 or the age', async ({ mount }) => {
  const component = await mount(story, { case: 'longName', width: '420px' })
  const line = (await component.getByTestId('run-line').boundingBox())!
  const age = (await component.getByTestId('run-line-age').boundingBox())!
  expect(age.x + age.width).toBeLessThanOrEqual(line.x + line.width)
  const t0 = component.getByTestId('run-line-t0')
  expect(await t0.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  const status = (await component
    .getByTestId('run-line-status')
    .locator('i')
    .boundingBox())!
  expect(status.x + status.width).toBeLessThanOrEqual(line.x + line.width)
  await expect(component.getByTestId('run-line-age')).toHaveText('18 h old')
  if (shots) await component.screenshot({ path: `${shots}/long-name.png` })
})

test('a newer run in progress opens the task overview', async ({ mount }) => {
  const component = await mount(story, { newerRun: true })
  const newer = component.getByRole('button', {
    name: 'Newer run in progress',
  })
  await expect(newer).toHaveText('Newer run in progress')
  await newer.focus()
  await newer.press('Enter')
  await expect(component.getByTestId('opened')).toHaveText('1')
  if (shots) await component.screenshot({ path: `${shots}/newer.png` })
})

test('draws the focus ring inside what the line cuts off', async ({
  mount,
  page,
}) => {
  const component = await mount(story, {
    case: 'many',
    newerRun: true,
    width: '900px',
  })
  // A ring is for the keyboard
  await page.keyboard.press('Tab')
  for (const name of ['run-line-more', 'run-line-newer']) {
    const button = component.getByTestId(name)
    await button.focus()
    await expect(button).toHaveCSS('outline-style', 'solid')
    const outside = await button.evaluate((node) => {
      const { outlineOffset, outlineWidth } = getComputedStyle(node)
      return parseFloat(outlineOffset) + parseFloat(outlineWidth)
    })
    expect(outside).toBeLessThanOrEqual(0)
  }
})

test('keeps its height while the runs are loading', async ({ mount }) => {
  const loaded = await mount(story)
  const height = (await loaded.getByTestId('run-line').boundingBox())!.height
  const loading = await mount(story, { case: 'loading' })
  const line = loading.getByTestId('run-line')
  await expect(line).toHaveAttribute('aria-busy', 'true')
  expect((await line.boundingBox())!.height).toBe(height)
})

for (const theme of ['light', 'dark']) {
  for (const density of ['compact', 'touch']) {
    test(`has no accessibility violations, ${theme} ${density}`, async ({
      mount,
      page,
    }) => {
      const component = await mount(story, {
        theme,
        density,
        case: 'many',
        newerRun: true,
        width: '1200px',
      })
      await expect(component.getByTestId('run-line')).toBeVisible()
      await expectNoViolations(page)
      if (shots) {
        await component.screenshot({
          path: `${shots}/many-${theme}-${density}.png`,
        })
      }
    })
  }
}

test('says that a picked run is not shown, with which one in the list', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { missing: 'gone' })
  const more = component.getByTestId('run-line-more')
  await expect(more).toHaveText('+1 run no longer in FEWS', {
    useInnerText: true,
  })
  await expect(more).toHaveAccessibleName('+1 run no longer in FEWS')
  await more.click()
  const missing = page.getByTestId('run-line-missing')
  await expect(missing).toHaveText('mc0:7 · Run no longer in FEWS')
  await expectNoViolations(page)

  const several = await mount(story, {
    case: 'many',
    missing: 'several',
    width: '1200px',
  })
  await expect(several.getByTestId('run-line-more')).toHaveAccessibleName(
    '+2 runs, Non-current, +3 runs not shown',
  )
  await several.getByTestId('run-line-more').click()
  await expect(missing).toHaveCount(3)
  await expect(missing.nth(1)).toHaveText('mc0:8 · Run not loaded')
  await expect(missing.nth(2)).toContainText('no data on this display')
})
