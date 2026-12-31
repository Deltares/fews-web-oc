import { expect, test, type Locator, type Page } from '@playwright/test'

const topOf = async (locator: Locator) =>
  Math.round((await locator.boundingBox())!.y)

/** The row of a task run, by the time of its message */
const runOf = (list: Locator, time: string) =>
  list.locator('[data-index]', { hasText: time }).first()

async function refresh(page: Page, total: number) {
  await page.evaluate(() => window.addLogs!())
  // Without moving the focus, as a press on the button would
  await page
    .getByRole('button', { name: 'Refresh' })
    .evaluate((button: HTMLElement) => button.click())
  const day = page.getByRole('navigation', { name: 'Days and messages' })
  await expect(day.locator('[data-mark]').first()).toHaveAccessibleName(
    new RegExp(`${total} messages`),
  )
}

for (const story of ['NewLogs', 'NewLogsSidePanel']) {
  test(`${story}: an open run stays open and at its place`, async ({
    mount,
    page,
  }) => {
    await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = page.locator('[data-name="ui-virtual-list"]')
    const run = runOf(list, '11:57')
    await run.getByRole('button').click()
    await expect(run.getByText('Message 4 of day 1')).toBeVisible()
    const top = await topOf(run)

    for (const total of [11, 14]) {
      await refresh(page, total)
      await expect(run.getByText('Message 4 of day 1')).toBeVisible()
      await expect(list.locator('[aria-expanded="true"]')).toHaveCount(1)
      await expect.poll(() => topOf(run)).toBe(top)
    }

    // Also after it was out of view, where only a row with the focus stays
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
    await expect(list.getByText('Message 4 of day 1')).toHaveCount(0)
    await list.evaluate((el) => (el.scrollTop = 0))
    await expect(run.getByText('Message 4 of day 1')).toBeVisible()
  })

  test(`${story}: the rows stay at their place, but for the top`, async ({
    mount,
    page,
  }) => {
    await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = page.locator('[data-name="ui-virtual-list"]')
    await expect(runOf(list, '12:00')).toBeVisible()
    await refresh(page, 11)
    await expect(runOf(list, '12:03')).toBeInViewport()

    await list.evaluate((el) => (el.scrollTop = 700))
    const row = list.locator('[data-index="14"]')
    await expect(row).toBeInViewport()
    const time = (await row.textContent())!.match(/\d\d:\d\d/)![0]
    const top = await topOf(row)
    await refresh(page, 14)
    await expect.poll(() => topOf(list.locator('[data-index="17"]'))).toBe(top)
    await expect(list.locator('[data-index="17"]')).toContainText(time)
  })
}

const listOf = (page: Page) => page.locator('[data-name="ui-virtual-list"]')
const frames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  )

for (const story of ['NewLogs', 'NewLogsSidePanel']) {
  test(`${story}: a refresh without news does not move the list`, async ({
    mount,
    page,
  }) => {
    await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = listOf(page)
    await expect(runOf(list, '12:00')).toBeVisible()
    // Past rows that were never drawn, as with the scrollbar
    await list.evaluate((el) => (el.scrollTop = 1400))
    await frames(page)
    const before = await list.evaluate((el) => el.scrollTop)
    for (let time = 0; time < 3; time++) {
      const answers = await page.evaluate(() => window.logAnswers!)
      await page
        .getByRole('button', { name: 'Refresh' })
        .evaluate((button: HTMLElement) => button.click())
      await expect
        .poll(() => page.evaluate(() => window.logAnswers!))
        .toBeGreaterThan(answers)
      await frames(page)
      expect(await list.evaluate((el) => el.scrollTop)).toBe(before)
    }
  })
}

for (const { what, name, scrolls } of [
  {
    what: 'a run out of view',
    name: /Message 4 of day 1|11:57/,
    scrolls: true,
  },
  { what: 'a note out of view', name: /Note 3/, scrolls: true },
  { what: 'a note in view', name: /Note 3/, scrolls: false },
]) {
  test(`${what} keeps the focus when messages arrive`, async ({
    mount,
    page,
  }) => {
    await mount('components/logdisplay/LogDayMarks/Notes')
    const list = listOf(page)
    await list
      .locator('[data-index]', { hasText: name })
      .first()
      .getByRole('button')
      .first()
      .focus()
    if (scrolls) {
      await list.evaluate((el) => (el.scrollTop = 1400))
      await frames(page)
    }
    await refresh(page, 12)
    await frames(page)
    const row = await page.evaluate(
      () => document.activeElement?.closest('[data-index]')?.textContent,
    )
    expect(row).toMatch(name)
  })
}

for (const story of ['Notes', 'NotesSidePanel']) {
  test(`${story}: a note that the user adds comes into view`, async ({
    mount,
    page,
  }) => {
    await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = listOf(page)
    const run = runOf(list, '12:00')
    await run.getByRole('button').click()
    await expect(list.locator('[aria-expanded="true"]')).toHaveCount(1)
    // A message of others does not move the run, which is read
    const top = await topOf(run)
    await refresh(page, 12)
    await expect.poll(() => topOf(run)).toBe(top)

    await page.evaluate(() => window.addLogs!())
    await page.getByRole('textbox', { name: 'Enter log message' }).fill('My')
    await page.getByRole('button', { name: 'Send' }).click()
    const note = list.getByText('My new note')
    await expect(note).toBeInViewport({ ratio: 1 })
    await frames(page)
    await expect(note).toBeInViewport({ ratio: 1 })
    await expect(list.locator('[data-index]').first()).toBeAttached()
  })
}

type LogChange = Parameters<NonNullable<Window['changeLogs']>>[0]

async function changeLogs(page: Page, change: LogChange) {
  const answers = await page.evaluate((change) => {
    window.changeLogs!(change)
    return window.logAnswers!
  }, change)
  await page
    .getByRole('button', { name: 'Refresh' })
    .evaluate((button: HTMLElement) => button.click())
  await expect
    .poll(() => page.evaluate(() => window.logAnswers!))
    .toBe(answers + 2)
  await frames(page)
  await frames(page)
}

/** The rows with a message that are in view, by their time */
const rowsInView = (list: Locator) =>
  list.evaluate((el) => {
    const { top, bottom } = el.getBoundingClientRect()
    return [...el.querySelectorAll<HTMLElement>('[data-index]')]
      .map((row) => {
        const rect = row.getBoundingClientRect()
        const time = /\d\d:\d\d/.exec(row.textContent)?.[0]
        return { time, top: rect.top - top, bottom: rect.bottom - top }
      })
      .filter((row) => row.time && row.bottom > 0 && row.top < bottom - top)
      .toSorted((a, b) => a.top - b.top)
  })

for (const place of ['top part', 'middle', 'end']) {
  for (const added of [0, 3, 100]) {
    for (const { what, lines } of [
      { what: 'no change', lines: 3 },
      { what: 'rows taller', lines: 5 },
      { what: 'rows lower', lines: 1 },
    ]) {
      test(`${place}: ${added} new rows, ${what}`, async ({ mount, page }) => {
        await mount('components/logdisplay/LogDayMarks/ChangingRows')
        const list = listOf(page)
        await expect(list.locator('[data-index="2"]')).toBeVisible()
        await list.evaluate((el, place) => {
          const end = el.scrollHeight - el.clientHeight
          el.scrollTop = { 'top part': 130, middle: end / 2 }[place] ?? end
        }, place)
        await frames(page)
        if (place === 'end') {
          await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
          await frames(page)
        }
        const before = await rowsInView(list)
        const kept = before[0]
        // Another row than the one that keeps its place
        const focused = before[3].time!
        await list
          .locator('[data-index]', { hasText: focused })
          .getByRole('button')
          .first()
          .evaluate((el: HTMLElement) => el.focus({ preventScroll: true }))

        await changeLogs(page, { added, lines })
        const after = await rowsInView(list)
        const row = after.find(({ time }) => time === kept.time)
        const isAtEnd = await list.evaluate(
          (el) => el.scrollHeight - el.clientHeight - el.scrollTop < 1,
        )
        // With lower rows there can be nothing left to scroll to
        if (!(isAtEnd && lines === 1)) {
          expect(row?.top).toBeCloseTo(kept.top, 0)
        }
        expect(
          await page.evaluate(
            () => document.activeElement?.closest('[data-index]')?.textContent,
          ),
        ).toContain(focused)
      })
    }
  }
}

for (const added of [0, 3, 100]) {
  for (const offset of [150, 5, -10]) {
    test(`an open run at ${offset} px grows, ${added} new rows`, async ({
      mount,
      page,
    }) => {
      await mount('components/logdisplay/LogDayMarks/ChangingRows')
      const list = listOf(page)
      const run = list.locator('[data-index]', { hasText: '19:58' }).first()
      await run.getByRole('button').click()
      await expect(run.getByText('Message 2')).toBeVisible()
      const topInList = async () => (await topOf(run)) - (await topOf(list))
      await list.evaluate(
        (el, by) => el.scrollBy({ top: by }),
        (await topInList()) - offset,
      )
      await frames(page)
      const top = await topInList()
      await changeLogs(page, { added, messages: 6 })
      await expect(run.getByText('Message 6')).toBeAttached()
      await frames(page)
      expect(Math.abs((await topInList()) - top)).toBeLessThanOrEqual(1)
    })
  }
}
