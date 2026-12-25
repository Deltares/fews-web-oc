import { test, expect, type Locator, type Page } from '@playwright/test'

// What the cells of the time series table show for values outside the range
// of their series, gaps, runs of flags, comments and changes by a user.
// First on the way a display has it: from what the web service answers.
// Then with the story that has every kind of cell.

const hour = 3_600_000

function row(component: Locator, time: number) {
  return component.locator(
    `tbody tr[data-row-id="${new Date(time).toISOString()}"]`,
  )
}

function cellAt(component: Locator, time: number, series: string) {
  return row(component, time).locator(`td[data-column-id="${series}"]`)
}

function note(component: Locator, series: string, id: string) {
  return component.locator(
    `thead th[data-column-id="${series}"] [data-note="${id}"]`,
  )
}

function headerOf(component: Locator, series: string) {
  return component.locator(`thead th[data-column-id="${series}"]`).last()
}

function viewport(component: Locator) {
  return component.locator('.ui-table__viewport')
}

/** The names of what a cell draws, as a screen reader gets them */
function names(locator: Locator) {
  return locator.evaluate((element) =>
    [...element.querySelectorAll('[aria-label]')].map((part) =>
      part.getAttribute('aria-label'),
    ),
  )
}

/** Scrolls as a user does: the table then stays where it is put */
async function scrollTo(component: Locator, scrollTop: number) {
  const view = viewport(component)
  // Not while the table is still opening at its data
  let previous = -1
  await expect
    .poll(async () => {
      const current = await view.evaluate((element) => element.scrollTop)
      const settled = current === previous
      previous = current
      return settled
    })
    .toBe(true)
  await view.dispatchEvent('pointerdown')
  await view.evaluate((element, top) => (element.scrollTop = top), scrollTop)
  await expect
    .poll(() => view.evaluate((element) => element.scrollTop))
    .toBe(scrollTop)
}

/** The first row that is fully below the header, and how far below it */
async function firstRowInView(component: Locator) {
  let found: { id: string; top: number } | null = null
  await expect
    .poll(async () => {
      found = await viewport(component).evaluate((element) => {
        const top = element
          .querySelector('thead')!
          .getBoundingClientRect().bottom
        const first = [
          ...element.querySelectorAll<HTMLElement>('tbody tr[data-row-id]'),
        ].find((item) => item.getBoundingClientRect().top >= top)
        return first
          ? {
              id: first.dataset.rowId!,
              top: Math.round(first.getBoundingClientRect().top - top),
            }
          : null
      })
      return found
    })
    .not.toBeNull()
  return found!
}

test.describe('the cells of the table of a display', () => {
  const story = 'table/TimeSeriesTableDisplay/FromDisplay'
  const start = Date.UTC(2025, 2, 1)
  const rowCount = 30
  const at = (index: number) => start + index * hour
  /** The time of FEWS: twenty minutes after the forecast starts */
  const now = at(15) + 20 * 60_000
  const missing = '-999.0'

  function piDate(time: number) {
    const [date, rest] = new Date(time).toISOString().split('T')
    return { date, time: rest.slice(0, 8) }
  }

  type PiEvent = {
    value: string
    flag: string
    comment?: string
    user?: string
  }
  /** The events the web service has for a series, by row; none for undefined */
  const events: Record<string, (index: number) => PiEvent | undefined> = {
    // A hindcast: FEWS fills the times after its last value. Five unreliable
    // values, a comment and a value a user changed.
    'level-north': (index) => {
      if (index >= 15) return { value: missing, flag: '8' }
      if (index === 3) return { value: '2.31', flag: '0', comment: 'Checked' }
      if (index === 4) return { value: '2.30', flag: '1', user: 'forecaster' }
      return {
        value: (2 + index / 100).toFixed(2),
        flag: index >= 5 && index <= 9 ? '6' : '0',
      }
    },
    // A forecast: only its values
    'level-south': (index) =>
      index >= 15
        ? { value: (3 + index / 100).toFixed(2), flag: '0' }
        : undefined,
    // Hourly: two times without a value, and two times without an event
    rainfall: (index) => {
      if (index === 10 || index === 11) return { value: missing, flag: '9' }
      if (index === 20 || index === 21) return undefined
      return { value: (index / 10).toFixed(1), flag: '0' }
    },
    // Every three hours; the event of row 12 is not there
    index: (index) =>
      index % 3 === 0 && index !== 12
        ? { value: String(40 + index), flag: '0' }
        : undefined,
  }
  const steps: Record<string, string> = { index: '3' }

  function timeSeriesAnswer(key: string) {
    const seriesEvents = []
    for (let index = 0; index < rowCount; index++) {
      const event = events[key](index)
      if (event) seriesEvents.push({ ...piDate(at(index)), ...event })
    }
    return {
      version: '1.34',
      timeZone: '0.0',
      timeSeries: [
        {
          header: {
            type: 'instantaneous',
            moduleInstanceId: 'Import',
            locationId: key,
            parameterId: 'P',
            timeStep: { unit: 'hour', multiplier: steps[key] ?? '1' },
            startDate: piDate(at(0)),
            endDate: piDate(at(rowCount - 1)),
            missVal: missing,
            stationName: key,
            units: 'm',
          },
          events: seriesEvents,
        },
      ],
    }
  }

  const flags = [
    { flag: '0', source: 'ORIGINAL', quality: 'RELIABLE', name: 'Original' },
    { flag: '1', source: 'CORRECTED', quality: 'RELIABLE', name: 'Corrected' },
    {
      flag: '6',
      source: 'ORIGINAL',
      quality: 'UNRELIABLE',
      name: 'Unreliable',
    },
    {
      flag: '8',
      source: 'COMPLETED',
      quality: 'UNRELIABLE',
      name: 'Completed unreliable',
    },
    { flag: '9', source: 'ORIGINAL', quality: 'UNRELIABLE', name: 'Missing' },
  ]

  /** How the web service answers for a series, when not with its events */
  type Answer = 'fails' | 'no events' | Promise<unknown>
  async function answerRequests(
    page: Page,
    answers: Record<string, Answer> = {},
  ) {
    await page.route('**/test-fews/**', async (route) => {
      const url = new URL(route.request().url())
      const key = url.searchParams.get('series')
      const answer = key ? answers[key] : undefined
      if (answer === 'fails') return route.fulfill({ status: 500, body: '' })
      if (answer !== undefined) {
        // Not before the test lets it go
        if (answer !== 'no events') await answer
        const json = timeSeriesAnswer('level-north')
        json.timeSeries[0].events = []
        return route.fulfill({ json })
      }
      if (url.pathname.endsWith('/systemtime')) {
        return route.fulfill({ body: new Date(now).toISOString() })
      }
      if (url.pathname.endsWith('/flags'))
        return route.fulfill({ json: { flags } })
      if (!url.pathname.endsWith('/timeseries') || !key) {
        return route.fulfill({ json: {} })
      }
      return route.fulfill({ json: timeSeriesAnswer(key) })
    })
  }

  async function mountDisplay(
    mount: (story: string, props?: object) => Promise<Locator>,
    page: Page,
    answers: Record<string, Answer> = {},
  ) {
    await answerRequests(page, answers)
    const component = await mount(story)
    await expect(cellAt(component, at(14), 'level-north')).toHaveText('2.14')
    // The flags of FEWS have arrived: the unreliable values have their line
    await expect(
      cellAt(component, at(9), 'level-north').locator('.table-cell__run'),
    ).toHaveCount(1)
    return component
  }

  test('says "no values" of a series with an answer, not of one whose request failed', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page, {
      rainfall: 'no events',
      index: 'fails',
    })
    await expect(note(component, 'rainfall', 'empty')).toHaveText('no values')
    await expect(headerOf(component, 'index')).toBeVisible()
    await expect(note(component, 'index', 'empty')).toHaveCount(0)
  })

  test('does not say "no values" of a series that is still on its way', async ({
    mount,
    page,
  }) => {
    let arrive = () => {}
    const arrival = new Promise<void>((resolve) => (arrive = resolve))
    const component = await mountDisplay(mount, page, {
      'level-east': arrival,
    })
    // The display changes: the series it had stay, one is new
    await component.page().getByTestId('more-series').click()
    await expect(headerOf(component, 'level-east')).toBeVisible()
    await expect(cellAt(component, at(14), 'level-north')).toHaveText('2.14')
    await expect(note(component, 'level-east', 'empty')).toHaveCount(0)
    await page.waitForTimeout(500)
    await expect(note(component, 'level-east', 'empty')).toHaveCount(0)

    // Its answer is there, without events
    arrive()
    await expect(note(component, 'level-east', 'empty')).toHaveText('no values')
  })

  test('is blank outside the range of a series, however FEWS sends it', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page)

    // After the last value of the hindcast FEWS sends a flag without a value,
    // before the first value of the forecast nothing: both are blank
    for (const [time, series] of [
      [at(15), 'level-north'],
      [at(22), 'level-north'],
      [at(14), 'level-south'],
      [at(16), 'index'],
    ] as const) {
      const cell = cellAt(component, time, series)
      await expect(cell).toHaveText('')
      await expect(cell.locator('svg, i, [role="img"]')).toHaveCount(0)
      expect(await names(cell)).toEqual([])
    }

    // The flag FEWS sent is still in the tooltip; without an event there is
    // no tooltip that only says the cell is empty
    await cellAt(component, at(22), 'level-north').hover()
    await expect(page.getByRole('tooltip')).toContainText(
      'Completed unreliable',
    )
    await cellAt(component, at(14), 'level-south').hover()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
  })

  test('says in the header where a series starts or stops', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page)

    // Today, so the time alone: 14:00 and 15:00 in UTC, shown in local time
    const time = (index: number) =>
      new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(at(index))
    await expect(note(component, 'level-north', 'to')).toHaveText(
      `to ${time(14)}`,
    )
    await expect(note(component, 'level-south', 'from')).toHaveText(
      `from ${time(15)}`,
    )
    // These start and stop with the table: nothing to say
    await expect(
      component.locator('thead th[data-column-id="rainfall"] [data-note]'),
    ).toHaveCount(0)
    // Its last value is on the next day: with the date
    await expect(note(component, 'index', 'to')).toHaveText(
      `to 2 Mar, ${time(27)}`,
    )
    await expect(note(component, 'level-south', 'to')).toHaveCount(0)

    // The full text is the tooltip of the note
    await note(component, 'level-north', 'to').hover()
    await expect(page.getByRole('tooltip')).toContainText(
      /^Last value: 1 Mar 2025, /,
    )
  })

  test('draws a box where a value is missing between two values', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page)

    // An event without a value, and a time that was due without an event
    for (const index of [10, 11, 20, 21]) {
      const cell = cellAt(component, at(index), 'rainfall')
      await expect(cell.getByRole('img', { name: 'No value' })).toBeVisible()
      await expect(cell).toHaveText('')
    }
    await cellAt(component, at(20), 'rainfall').hover()
    const tooltip = page.getByRole('tooltip')
    await expect(tooltip).toContainText('No value')
    await expect(tooltip).toContainText(
      /from 1 Mar 2025, .* to 1 Mar 2025, .*, 2 times/,
    )
    // With an event its flag is told too
    await cellAt(component, at(10), 'rainfall').hover()
    await expect(tooltip).toContainText('Missing')

    // Every three hours: the hours between are not times of the series, the
    // one of noon is
    await expect(
      cellAt(component, at(12), 'index').getByRole('img', { name: 'No value' }),
    ).toBeVisible()
    for (const index of [10, 11, 13, 14]) {
      await expect(
        cellAt(component, at(index), 'index').locator('[role="img"]'),
      ).toHaveCount(0)
    }
  })

  test('marks a run of the same flag once, with a line along it', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page)

    // The latest row is on top: the run is shown from row 9 down to row 5
    for (const index of [5, 6, 7, 8, 9]) {
      const cell = cellAt(component, at(index), 'level-north')
      await expect(cell.locator('.table-cell__run')).toHaveAttribute(
        'data-run',
        'unreliable',
      )
      await expect(cell.locator('.table-cell__mark')).toHaveCount(
        index === 9 ? 1 : 0,
      )
      // Each value keeps the name of its flag
      expect(await names(cell)).toEqual(['Unreliable'])
    }
    await expect(
      cellAt(component, at(10), 'level-north').locator('.table-cell__run'),
    ).toHaveCount(0)

    await cellAt(component, at(7), 'level-north').locator('.value').hover()
    await expect(page.getByRole('tooltip')).toContainText('3 of 5 in this run')

    // The shape is directly before the numbers, the value at the right
    const cell = cellAt(component, at(9), 'level-north')
    const cellBox = (await cell.boundingBox())!
    const mark = (await cell.locator('.table-cell__mark').boundingBox())!
    const value = (await cell.locator('.value').boundingBox())!
    expect(mark.x).toBeGreaterThan(cellBox.x)
    expect(mark.x + mark.width).toBeLessThan(value.x)
    // Between them is the room of the pencil another cell of the column has
    expect(value.x - (mark.x + mark.width)).toBeLessThan(24)
    expect(cellBox.x + cellBox.width - (value.x + value.width)).toBeLessThan(16)
  })

  test('marks a comment with a corner and a saved change with a pencil', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page)

    const commented = cellAt(component, at(3), 'level-north')
    const corner = commented.getByRole('img', { name: 'Has a comment' })
    await expect(corner).toBeVisible()
    await expect(commented).toHaveText('2.31')
    // In the corner of the cell: it takes no room from the value
    const cellBox = (await commented.boundingBox())!
    const cornerBox = (await corner.boundingBox())!
    expect(Math.round(cornerBox.y - cellBox.y)).toBe(0)
    expect(
      Math.round(cellBox.x + cellBox.width - cornerBox.x - cornerBox.width),
    ).toBeLessThanOrEqual(1)

    // The event names a user: a pencil, also on a cell with a value
    const edited = cellAt(component, at(4), 'level-north')
    await expect(edited.getByRole('img', { name: 'Edited' })).toBeVisible()
    await expect(edited).toHaveText('2.3')
    // The values of the column stay aligned at the right
    const right = async (index: number) => {
      const box = (await cellAt(component, at(index), 'level-north')
        .locator('.value')
        .boundingBox())!
      return Math.round(box.x + box.width)
    }
    expect(await right(4)).toBe(await right(2))
    expect(await right(3)).toBe(await right(2))
  })

  test('copies the values as they are, without any of the marks', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page)
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await component.locator('tbody').evaluate((body) => {
      const range = document.createRange()
      range.selectNodeContents(body)
      const selection = getSelection()!
      selection.removeAllRanges()
      selection.addRange(range)
    })
    await page.keyboard.press('ControlOrMeta+c')
    const text = await page.evaluate(() => navigator.clipboard.readText())
    const lines = text
      .replace(/\r/g, '')
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => line.split('\t').map((cell) => cell.trim()))
    const lineOf = async (index: number) => {
      const date = await row(component, at(index))
        .locator('.table-date-value')
        .textContent()
      return lines.find((line) => line[0] === date)
    }
    // Date, level north, level south, rainfall, index
    // An unreliable value, a gap, a time between two values of the index
    expect((await lineOf(9))?.slice(1)).toEqual(['2.09', '', '0.9', '49'])
    expect((await lineOf(10))?.slice(1)).toEqual(['2.1', '', '', ''])
    // A comment, a change by a user
    expect((await lineOf(3))?.slice(1)).toEqual(['2.31', '', '0.3', '43'])
    expect((await lineOf(4))?.slice(1)).toEqual(['2.3', '', '0.4', ''])
    // Outside the range of the hindcast, a gap without an event
    expect((await lineOf(20))?.slice(1)).toEqual(['', '3.2', '', ''])
    // No word of a mark anywhere
    expect(text).not.toMatch(/[a-z]{4,}/i)
  })
})

test.describe('the kinds of cells of the time series table', () => {
  const story = 'table/TimeSeriesTableCells/SixCases'
  const start = Date.UTC(2025, 2, 1)
  const at = (index: number) => start + index * hour

  async function mountCells(
    mount: (story: string, props?: object) => Promise<Locator>,
    props: object = {},
  ) {
    const component = await mount(story, props)
    await expect(
      component.locator('tbody tr[data-row-id]').first(),
    ).toBeVisible()
    return component
  }

  for (const sort of ['ascending', 'descending'] as const) {
    test(`repeats the shape of a run on the first row in view, ${sort}`, async ({
      mount,
    }) => {
      const component = await mountCells(mount, { sort })
      const marks = component.locator(
        'td[data-column-id="simulated"] .table-cell__mark',
      )
      // The run of unreliable values is rows 14 to 37: with its first row as
      // the table shows it in view, only that one has the shape
      const head = sort === 'ascending' ? 14 : 37
      const rowHeight = (await row(component, at(40)).boundingBox())!.height
      const display = (index: number) =>
        sort === 'ascending' ? index : 71 - index
      await scrollTo(component, Math.round((display(head) - 2) * rowHeight))
      await expect(marks).toHaveCount(1)
      await expect(
        cellAt(component, at(head), 'simulated').locator('.table-cell__mark'),
      ).toBeVisible()

      // Scrolled into the run: the first row in view has it now
      await scrollTo(component, Math.round((display(head) + 6) * rowHeight))
      const first = await firstRowInView(component)
      await expect(
        row(component, new Date(first.id).getTime()).locator(
          'td[data-column-id="simulated"] .table-cell__mark',
        ),
      ).toBeVisible()
      // And the first row of the run, which is rendered above the view
      await expect(marks).toHaveCount(2)
      const inView = await viewport(component).evaluate((element) => {
        const top = element
          .querySelector('thead')!
          .getBoundingClientRect().bottom
        return [
          ...element.querySelectorAll(
            'td[data-column-id="simulated"] .table-cell__mark',
          ),
        ].filter((mark) => mark.getBoundingClientRect().top >= top).length
      })
      expect(inView).toBe(1)
      // Every cell of the run in view has its line
      await expect(
        row(component, new Date(first.id).getTime()).locator(
          'td[data-column-id="simulated"] .table-cell__run',
        ),
      ).toBeVisible()
    })
  }

  test('says once in the header that every value has the same flag', async ({
    mount,
    page,
  }) => {
    const component = await mountCells(mount, { sort: 'ascending' })
    await expect(note(component, 'estimate', 'flag')).toHaveText(
      'all unreliable',
    )
    await expect(note(component, 'simulated', 'flag')).toHaveCount(0)

    await scrollTo(component, 300)
    const estimate = component.locator('td[data-column-id="estimate"]')
    // A quiet line and no shapes; each value keeps the name of its flag
    await expect(estimate.locator('.table-cell__mark')).toHaveCount(0)
    await expect(
      estimate.locator('.table-cell__run[data-quiet]').first(),
    ).toBeVisible()
    expect(await names(cellAt(component, at(20), 'estimate'))).toEqual([
      'Unreliable',
    ])
    await cellAt(component, at(20), 'estimate').locator('.value').hover()
    await expect(page.getByRole('tooltip')).toContainText('Missing')
  })

  test('tells a doubtful run from an unreliable one without colour', async ({
    mount,
  }) => {
    const component = await mountCells(mount, { sort: 'ascending' })
    await scrollTo(component, 300)
    const style = (series: string, index: number) =>
      cellAt(component, at(index), series)
        .locator('.table-cell__run')
        .evaluate((element) => getComputedStyle(element).borderLeftStyle)
    expect(await style('level', 12)).toBe('dashed')
    expect(await style('simulated', 14)).toBe('solid')
    await expect(
      cellAt(component, at(12), 'level').locator('.table-cell__mark'),
    ).toHaveAttribute('data-shape', 'triangle')
    await expect(
      cellAt(component, at(14), 'simulated').locator('.table-cell__mark'),
    ).toHaveAttribute('data-shape', 'diamond')
    // The dot of an accumulation reset is at the same place: the left edge
    const reset = cellAt(component, at(24), 'rain')
    await expect(
      reset.getByRole('img', { name: 'Accumulation reset' }),
    ).toBeVisible()
    const cellBox = (await reset.boundingBox())!
    const dot = (await reset.locator('.table-cell__mark').boundingBox())!
    const dotValue = (await reset.locator('.value').boundingBox())!
    expect(dot.x).toBeGreaterThan(cellBox.x)
    expect(dot.x + dot.width).toBeLessThan(dotValue.x)
    expect(dotValue.x - (dot.x + dot.width)).toBeLessThan(24)
  })

  test('keeps a comment and a user visible outside the range', async ({
    mount,
  }) => {
    const component = await mountCells(mount, { sort: 'ascending' })
    await scrollTo(component, 1200)
    expect(await names(cellAt(component, at(50), 'rain'))).toEqual([
      'Has a comment',
    ])
    expect(await names(cellAt(component, at(52), 'rain'))).toEqual(['Edited'])
    expect(await names(cellAt(component, at(51), 'rain'))).toEqual([])
    // A gap with a comment has both
    await scrollTo(component, 400)
    expect(await names(cellAt(component, at(20), 'rain'))).toEqual([
      'Has a comment',
      'No value',
    ])
  })

  test('has "no values" for a series without any, and the date when it is not today', async ({
    mount,
  }) => {
    const component = await mountCells(mount, {
      sort: 'ascending',
      now: new Date(at(100)).toISOString(),
    })
    await expect(note(component, 'temperature', 'empty')).toHaveText(
      'no values',
    )
    // Now is on another day than T0: a time alone would not be clear
    await expect(note(component, 'level', 'to')).toHaveText(
      /^to 2 Mar, \d\d:00$/,
    )
    await expect(note(component, 'forecast', 'from')).toHaveText(
      /^from 2 Mar, \d\d:00$/,
    )
  })

  test('keeps the time of a header note in a column that is too narrow for it', async ({
    mount,
  }) => {
    const component = await mountCells(mount, {
      sort: 'ascending',
      now: new Date(at(100)).toISOString(),
    })
    // The forecast is in a group: its column is as narrow as its values
    const fromNote = note(component, 'forecast', 'from')
    const text = fromNote.locator('.table-column-header__note-text')
    const header = component
      .locator('thead th[data-column-id="forecast"]')
      .last()
    const headerBox = (await header.boundingBox())!
    const textBox = (await text.boundingBox())!
    expect(textBox.x).toBeGreaterThanOrEqual(Math.floor(headerBox.x))
    expect(textBox.x + textBox.width).toBeLessThanOrEqual(
      Math.ceil(headerBox.x + headerBox.width),
    )
    // The word before it has no room: a sign stands in for it, so it is
    // still clear that the time is a start. What is read stays the word.
    const shown = (item: Locator) =>
      item.locator('.table-column-header__note-box').evaluate((box) => {
        const word = box.querySelector('.table-column-header__note-word')!
        const sign = getComputedStyle(box, '::after')
        return {
          word: word.getBoundingClientRect().width > 2,
          sign: sign.display === 'none' ? '' : sign.content,
        }
      })
    expect(await shown(fromNote)).toEqual({ word: false, sign: '"≥" / ""' })
    // The hour is that of the time zone of the browser
    await expect(fromNote).toHaveText(/^from 2 Mar, \d\d:00$/)
    // With room for it the word is there, and the sign is not
    expect(await shown(note(component, 'estimate', 'from'))).toEqual({
      word: true,
      sign: '',
    })
    // The word is then as near to the time as a space is wide
    const space = await note(component, 'estimate', 'from').evaluate((item) => {
      const word = item
        .querySelector('.table-column-header__note-word')!
        .getBoundingClientRect()
      const text = item
        .querySelector('.table-column-header__note-text')!
        .getBoundingClientRect()
      return text.left - word.right
    })
    expect(space).toBeGreaterThanOrEqual(1)
    expect(space).toBeLessThanOrEqual(6)
    // The note does not make its column wider than the values need
    expect(
      await fromNote.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true)
  })

  test.describe('with rows that are not loaded', () => {
    test('says so at the edge, following the sort order', async ({ mount }) => {
      const ascending = await mountCells(mount, {
        sort: 'ascending',
        loadMore: true,
        after: false,
      })
      await expect(ascending.getByTestId('table-edge-top')).toHaveText(
        'Earlier rows not loaded',
      )
      await expect(ascending.getByTestId('table-edge-bottom')).toHaveCount(0)

      const descending = await mountCells(mount, {
        sort: 'descending',
        loadMore: true,
        after: false,
      })
      await expect(descending.getByTestId('table-edge-bottom')).toHaveText(
        'Earlier rows not loaded',
      )
      await expect(descending.getByTestId('table-edge-top')).toHaveCount(0)

      const both = await mountCells(mount, {
        sort: 'descending',
        loadMore: true,
      })
      await expect(both.getByTestId('table-edge-top')).toHaveText(
        'Later rows not loaded',
      )
      // The note alone does not ask for more rows
      await expect(both.getByTestId('load-more-count')).toHaveText('0')
    })

    test('says nothing when the table does not load more rows', async ({
      mount,
    }) => {
      const component = await mountCells(mount, { sort: 'ascending' })
      await expect(component.locator('.table-edge-note')).toHaveCount(0)
    })

    test('is not certain where a series starts until all rows are there', async ({
      mount,
    }) => {
      const component = await mountCells(mount, {
        sort: 'descending',
        loadMore: true,
        after: false,
      })
      // Later rows are all there, earlier ones can come
      await expect(note(component, 'level', 'to')).toBeVisible()
      await expect(note(component, 'forecast', 'from')).toHaveCount(0)
      await expect(note(component, 'temperature', 'empty')).toHaveCount(0)

      await component.getByTestId('no-more-before').click()
      await expect(note(component, 'forecast', 'from')).toBeVisible()
      await expect(note(component, 'temperature', 'empty')).toBeVisible()
      await expect(component.locator('.table-edge-note')).toHaveCount(0)
    })

    test('keeps the rows where they are when the note above them goes', async ({
      mount,
    }) => {
      const component = await mountCells(mount, {
        sort: 'ascending',
        loadMore: true,
        after: false,
        // Not near an end: scrolling there must not ask for more rows
        height: '420px',
      })
      await scrollTo(component, 800)
      const before = await firstRowInView(component)

      await component.getByTestId('no-more-before').click()
      await expect(component.getByTestId('table-edge-top')).toHaveCount(0)
      // The headers can now say where the series start, and get higher: the
      // same row is still the first one under them
      await expect(note(component, 'forecast', 'from')).toBeVisible()
      await expect.poll(() => firstRowInView(component)).toEqual(before)
      await expect(component.getByTestId('load-more-count')).toHaveText('0')
    })
  })

  test('a gap can appear when earlier rows bring a value before it', async ({
    mount,
  }) => {
    // Loaded from row 21: the series of the rain starts with a time without
    // a value, which is then before its first value
    const component = await mountCells(mount, {
      sort: 'ascending',
      firstRow: 21,
    })
    await scrollTo(component, 0)
    await expect(cellAt(component, at(22), 'rain')).toHaveText(/\d/)
    await expect(
      cellAt(component, at(21), 'rain').locator('.table-cell__gap'),
    ).toHaveCount(0)

    await component.getByTestId('earlier-rows').click()
    await expect(
      cellAt(component, at(21), 'rain').getByRole('img', { name: 'No value' }),
    ).toBeVisible()
  })

  test('stays at its row when a refresh takes many rows above it away', async ({
    mount,
  }) => {
    const component = await mountCells(mount, {
      sort: 'ascending',
      height: '420px',
    })
    // Near the end of the table: with 24 rows less it cannot stand as low
    const view = viewport(component)
    const max = await view.evaluate(
      (element) => element.scrollHeight - element.clientHeight,
    )
    await scrollTo(component, max - 40)
    const before = await firstRowInView(component)

    await component.getByTestId('fewer-rows').click()
    await expect(row(component, at(0))).toHaveCount(0)
    await expect(component.getByTestId('table-status-row-count')).toContainText(
      '48 rows',
    )
    await expect.poll(() => firstRowInView(component)).toEqual(before)
  })

  test('stands at the same row after the density changed while it was hidden', async ({
    mount,
  }) => {
    const component = await mountCells(mount, {
      sort: 'ascending',
      height: '420px',
    })
    try {
      await scrollTo(component, 28 * 30)
      const before = await firstRowInView(component)
      const rowHeight = (await row(
        component,
        new Date(before.id).getTime(),
      ).boundingBox())!.height

      await component.getByTestId('hide').click()
      await component.getByTestId('touch').click()
      await component.getByTestId('show').click()
      await expect
        .poll(
          async () =>
            (await row(component, new Date(before.id).getTime()).boundingBox())
              ?.height,
        )
        .toBeGreaterThan(rowHeight)
      await expect
        .poll(async () => (await firstRowInView(component)).id)
        .toBe(before.id)
      // All rows have their new height, so the last one can be reached
      const shown = (await row(
        component,
        new Date(before.id).getTime(),
      ).boundingBox())!.height
      await expect
        .poll(() =>
          component
            .locator('.ui-table__viewport')
            .evaluate((element) => element.scrollHeight),
        )
        // The story has 72 rows
        .toBeGreaterThanOrEqual(72 * shown)
    } finally {
      await component.getByTestId('compact').click()
    }
  })

  test('stands at the same row when the density changes far from the first row', async ({
    mount,
  }) => {
    const component = await mountCells(mount, {
      sort: 'ascending',
      height: '420px',
    })
    try {
      await scrollTo(component, 40 * 30)
      const before = await firstRowInView(component)
      const time = new Date(before.id).getTime()
      const rowHeight = (await row(component, time).boundingBox())!.height

      await component.getByTestId('touch').click()
      await expect
        .poll(async () => (await row(component, time).boundingBox())?.height)
        .toBeGreaterThan(rowHeight)
      const shown = (await row(component, time).boundingBox())!.height
      // The rows that are not drawn have the new height too: 72 rows
      await expect
        .poll(() =>
          component
            .locator('.ui-table__viewport')
            .evaluate((element) => element.scrollHeight),
        )
        .toBeGreaterThanOrEqual(72 * shown)
      await expect
        .poll(async () => (await firstRowInView(component)).id)
        .toBe(before.id)
    } finally {
      await component.getByTestId('compact').click()
    }
  })

  test('keeps the widths of its columns while marks scroll in and out of view', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 440 })
    const component = await mount('table/TimeSeriesTableCells/FlagColumns', {
      count: 6,
    })
    await expect(
      component.locator('tbody tr[data-row-id]').first(),
    ).toBeVisible()
    const view = viewport(component)
    const widths = () =>
      view.evaluate((element) =>
        [...element.querySelectorAll('thead th')].map(
          (header) => header.getBoundingClientRect().width,
        ),
      )
    const marks = () => component.locator('.table-cell__mark').count()

    // At the start of the table the runs with a shape are in view
    await view.evaluate((element) => (element.scrollTop = 0))
    await expect.poll(marks).toBeGreaterThan(0)
    const atStart = await widths()
    await view.evaluate((element) => (element.scrollTop = element.scrollHeight))
    await expect.poll(marks).toBe(0)
    expect(await widths()).toEqual(atStart)
    // A column is as narrow as its numbers and their marks: the mark of a
    // flag is within 40 px of its own number
    await view.evaluate((element) => (element.scrollTop = 0))
    await expect.poll(marks).toBeGreaterThan(0)
    const distance = await component
      .locator('.table-cell__mark')
      .first()
      .evaluate((mark) => {
        const value = mark.closest('td')!.querySelector('.value')!
        return (
          value.getBoundingClientRect().left -
          mark.getBoundingClientRect().right
        )
      })
    expect(distance).toBeGreaterThanOrEqual(0)
    expect(distance).toBeLessThan(40)
  })

  for (const density of ['compact', 'comfortable'] as const) {
    for (const longNames of [false, true]) {
      const kind = longNames ? 'wider than its numbers' : 'narrow'
      test(`the line of a run is nearer to its own numbers, in a ${kind} column, ${density}`, async ({
        mount,
        page,
      }) => {
        await page.setViewportSize({ width: 1366, height: 600 })
        const component = await mount(
          'table/TimeSeriesTableCells/FlagColumns',
          { count: 6, density, longNames },
        )
        const view = viewport(component)
        await expect(
          component.locator('tbody tr[data-row-id]').first(),
        ).toBeVisible()
        await view.evaluate((element) => (element.scrollTop = 0))
        const rowAt = (index: number) =>
          row(component, Date.UTC(2025, 2, 1) + index * hour)
        await expect(rowAt(7)).toBeVisible()

        // The places in a row, from the number of the column on the left to
        // the number of the column itself
        const places = (index: number, series: string, left: string) =>
          rowAt(index).evaluate(
            (element, [series, left]) => {
              const cell = element.querySelector(
                `td[data-column-id="${series}"]`,
              )!
              const box = (selector: string, from: Element = cell) =>
                from.querySelector(selector)?.getBoundingClientRect()
              const neighbour = element.querySelector(
                `td[data-column-id="${left}"]`,
              )!
              const line = box('.table-cell__run')!
              const value = box('.value')!
              const shape = box('.table-cell__mark')
              return {
                line: line.left,
                own: value.left - line.right,
                neighbour: line.left - box('.value', neighbour)!.right,
                shape: shape && {
                  afterLine: shape.left - line.right,
                  beforeValue: value.left - shape.right,
                },
              }
            },
            [series, left],
          )

        // Two columns with a run next to each other: s3 doubtful from row
        // 3, s4 unreliable from row 5. The first cell of a run has the shape.
        const first = await places(5, 's4', 's3')
        expect(first.shape!.afterLine).toBeGreaterThanOrEqual(1)
        expect(first.shape!.beforeValue).toBeGreaterThanOrEqual(1)
        // Below it the place of the shape is empty
        for (const [series, left] of [
          ['s4', 's3'],
          ['s3', 's2'],
          // Every value unreliable: the quiet line, at the same place
          ['s1', 's0'],
        ]) {
          const below = await places(7, series, left)
          expect(below.shape).toBeUndefined()
          expect(below.own).toBeGreaterThanOrEqual(12)
          expect(below.own).toBeLessThanOrEqual(20)
          expect(below.neighbour).toBeGreaterThanOrEqual(below.own * 1.5)
          if (longNames) expect(below.neighbour).toBeGreaterThan(below.own * 3)
        }
        // One straight place for all rows of the column
        expect((await places(7, 's4', 's3')).line).toBe(first.line)
        expect((await places(9, 's4', 's3')).line).toBe(first.line)
      })
    }
  }

  for (const density of ['compact', 'comfortable'] as const) {
    test(`a short flagged number is nearer to its line than the column on the left, ${density}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 1366, height: 600 })
      const component = await mount('table/TimeSeriesTableCells/FlagColumns', {
        count: 6,
        density,
        mixedLengths: true,
      })
      await expect(
        component.locator('tbody tr[data-row-id]').first(),
      ).toBeVisible()
      await viewport(component).evaluate((element) => (element.scrollTop = 0))
      const rowAt = (index: number) =>
        row(component, Date.UTC(2025, 2, 1) + index * hour)
      await expect(rowAt(7)).toBeVisible()
      const places = (index: number) =>
        rowAt(index).evaluate((element) => {
          const box = (series: string, selector: string) =>
            element
              .querySelector(`td[data-column-id="${series}"] ${selector}`)!
              .getBoundingClientRect()
          const line = box('s4', '.table-cell__run')
          return {
            text: element.querySelector('td[data-column-id="s4"] .value')!
              .textContent,
            line: line.left,
            own: box('s4', '.value').left - line.right,
            neighbour: line.left - box('s3', '.value').right,
          }
        })
      // 5.10 and 1234.50 in one run: the line is at one place, the long
      // number does not touch it and the short one is still nearer to it
      // than the number of the column on the left
      const short = await places(6)
      const long = await places(7)
      expect(short.text).toBe('5.1')
      expect(long.text).toBe('1234.5')
      expect(long.line).toBe(short.line)
      expect(long.own).toBeGreaterThanOrEqual(12)
      expect(short.own).toBeGreaterThan(long.own + 15)
      expect(short.neighbour).toBeGreaterThanOrEqual(short.own * 1.25)
    })
  }
})
