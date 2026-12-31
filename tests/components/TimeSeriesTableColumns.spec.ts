import { test, expect, type Locator } from '@playwright/test'
import { expectNoViolations } from './axe'

// The columns of the time series table: groups of series that share the
// start of their name, and values with the decimals of their column

const forecast = 'table/TimeSeriesTableReading/Forecast'
const columns = 'table/TimeSeriesTableColumns/Columns'

function header(component: Locator, id: string) {
  // With groups the first header row has an empty cell for a single column
  return component.locator(`thead th[data-column-id="${id}"]`).last()
}

/** The name a header shows; its cell also holds the text of its tooltip */
function name(component: Locator, id: string) {
  return header(component, id).locator(
    '.table-header-name, .table-column-header__name',
  )
}

/** The values of a column as they are drawn: with their zeros; "–" for a gap */
function values(component: Locator, id: string) {
  return component
    .locator(`tbody tr[data-row-id] td[data-column-id="${id}"]`)
    .evaluateAll((cells) =>
      cells.map((cell) => {
        if (cell.querySelector('.table-cell__gap')) return '–'
        const value = cell.querySelector<HTMLElement>('.value')
        return (
          (value?.textContent?.trim() ?? '') + (value?.dataset.padding ?? '')
        )
      }),
    )
}

/** Whether all text of the element is drawn inside the cell around it */
function isTextInCell(locator: Locator) {
  return locator.evaluate((element) => {
    const cell = element.closest('th, td')!.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(element)
    const clipped = [element, ...element.querySelectorAll('*')].some(
      (part) => part.scrollWidth > part.clientWidth + 1,
    )
    return (
      !clipped &&
      [...range.getClientRects()].every(
        (rect) =>
          rect.left >= cell.left - 1 &&
          rect.right <= cell.right + 1 &&
          rect.top >= cell.top - 1 &&
          rect.bottom <= cell.bottom + 1,
      )
    )
  })
}

/**
 * Where the parts of the lowest header row are, in px from the top of the
 * header: the ends of the names and of the coloured lines, and the middles of
 * the buttons
 */
function headerEdges(component: Locator) {
  return component.locator('thead').evaluate((thead) => {
    const top = thead.getBoundingClientRect().top
    const boxes = (selector: string) =>
      [...thead.querySelectorAll(`tr:last-child ${selector}`)].map((element) =>
        element.getBoundingClientRect(),
      )
    const names = boxes(':is(.table-column-header, .ui-table__sort-button)')
    return {
      names: names.map((box) => box.bottom - top),
      nameHeights: names.map((box) => box.height),
      lines: boxes('.ui-table__column-accent').map((box) => box.bottom - top),
      buttons: boxes('.ui-table__actions button').map(
        (box) => (box.top + box.bottom) / 2 - top,
      ),
    }
  })
}

function spread(values: number[]) {
  return Math.max(...values) - Math.min(...values)
}

function expectOneHeight(edges: Awaited<ReturnType<typeof headerEdges>>) {
  for (const heights of [edges.names, edges.lines, edges.buttons]) {
    expect(heights.length).toBeGreaterThan(5)
    expect(spread(heights)).toBeLessThan(1)
  }
}

function width(locator: Locator) {
  return locator.evaluate((element) => element.getBoundingClientRect().width)
}

test.describe('columns of the time series table', () => {
  test('series that share the start of their name and their unit are a group', async ({
    mount,
  }) => {
    const component = await mount(forecast)

    await expect(
      component.locator('thead tr').first().locator('.table-header-name'),
    ).toHaveText(['Turbidity Main Channel[NTU]', 'Oxygen Main Channel[mg/l]'])
    await expect(header(component, 'group-0')).toHaveAttribute('colspan', '6')

    // A column has what tells it apart; forecast and hindcast stay visible
    const names = component
      .locator('thead tr')
      .last()
      .locator('.table-header-name')
    await expect(names).toHaveText([
      'Alpha Forecast',
      'Beta Forecast',
      'Gamma Forecast',
      'Alpha Hindcast',
      'Beta Hindcast',
      'Gamma Hindcast',
      'Alpha Forecast',
      'Beta Forecast',
      'Gamma Forecast',
      'Alpha Hindcast',
      'Beta Hindcast',
      'Gamma Hindcast',
    ])
    // The coloured line of each series stays under its header
    await expect(component.locator('.ui-table__column-accent')).toHaveCount(12)

    await expectNoViolations(component.page())
  })

  test('the full name of a column is its tooltip, by mouse and by keyboard', async ({
    mount,
    page,
  }) => {
    const component = await mount(forecast)
    const name = header(component, 'ntu-alpha-forecast').getByRole('button')
    await expect(name).toHaveText('Alpha Forecast')

    await name.hover()
    await expect(page.getByRole('tooltip')).toHaveText(
      'Turbidity Main Channel Alpha [1] Forecast [NTU]',
    )
    await page.mouse.move(0, 0)

    // The names of the header are one tab stop
    const stops = component.locator('[data-table-header-name][tabindex="0"]')
    await expect(stops).toHaveCount(1)
    await stops.focus()
    await expect(stops).toHaveText('Turbidity Main Channel[NTU]')
    await page.keyboard.press('ArrowRight')
    await expect(header(component, 'group-1').getByRole('button')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(name).toBeFocused()
    await expect(name).toHaveAttribute('tabindex', '0')
    await expect(stops).toHaveCount(1)
    await expect(page.getByRole('tooltip')).toHaveText(
      'Turbidity Main Channel Alpha [1] Forecast [NTU]',
    )
    await page.keyboard.press('End')
    await expect(
      header(component, 'mg/l-gamma-hindcast').getByRole('button'),
    ).toBeFocused()
  })

  test('a series without a shared name has its full name and unit, without a group', async ({
    mount,
  }) => {
    const component = await mount(columns)

    await expect(name(component, 'group-0')).toHaveText(
      'Discharge River North[m3/s]',
    )
    await expect(name(component, 'upstream')).toHaveText('Upstream')
    await expect(name(component, 'downstream')).toHaveText('Downstream')
    // Another unit never shares a group
    await expect(name(component, 'level')).toHaveText(
      'Discharge River North Level [m]',
    )
    // Too long for one line: two lines, with the name as its tooltip
    await expect(header(component, 'level').getByRole('button')).toHaveCount(1)
    // Without a unit, and without a name
    await expect(name(component, 'rain')).toHaveText('Rainfall')
    await expect(name(component, 'nameless')).toHaveText('nameless')
    // No legend text: the name in the header of its time series
    await expect(name(component, 'evaporation')).toHaveText('Evaporation')

    await expectNoViolations(component.page())
  })

  test('a long group name takes two lines and is not cut off', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 700, height: 500 })
    const component = await mount(columns, { width: '680px' })
    const group = header(component, 'group-5')
    await component
      .locator('.ui-table__viewport')
      .evaluate((element) => (element.scrollLeft = element.scrollWidth))

    const button = group.getByRole('button', {
      name: /behind the old lock \[°C\]$/,
    })
    expect(await isTextInCell(button)).toBe(true)
    await expect(group.locator('.table-header-name__suffix')).toHaveText('[°C]')
    await expect(name(component, 'lower')).toHaveText('lower sensor')
    await expect(name(component, 'upper')).toHaveText('upper sensor')
    // More than one line, in a row that is as high as the name needs
    const oneLine = (await header(component, 'group-0').boundingBox())!.height
    expect((await group.boundingBox())!.height).toBeGreaterThanOrEqual(oneLine)
    expect((await button.boundingBox())!.height).toBeGreaterThan(24)
  })

  test('group names start at one height, and column names end at one height', async ({
    mount,
  }) => {
    const component = await mount(columns)
    const edges = (selector: string, edge: 'top' | 'bottom') =>
      component
        .locator(selector)
        .evaluateAll(
          (elements, side) =>
            elements.map((element) => element.getBoundingClientRect()[side]),
          edge,
        )

    // One of the groups has a name of two lines
    const groups = await edges('thead .table-header-name--group', 'top')
    expect(groups).toHaveLength(2)
    expect(spread(groups)).toBeLessThan(1)

    // Names with one line, with two and with a note under them
    const names = await edges('thead .table-column-header', 'bottom')
    expect(names.length).toBeGreaterThan(5)
    expect(spread(names)).toBeLessThan(1)
  })

  for (const { title, story, props } of [
    { title: 'names of one and two lines', story: columns, props: {} },
    {
      title: 'touch density, in German',
      story: columns,
      props: { density: 'touch', locale: 'de', width: '390px' },
    },
    { title: 'notes under the names', story: forecast, props: {} },
  ]) {
    test(`in a header with buttons, names and lines end at one height: ${title}`, async ({
      mount,
    }) => {
      const component = await mount(story, { ...props, editable: true })
      const button = component
        .locator('thead')
        .getByRole('button', { name: /^Edit | bearbeiten$/ })
        .nth(1)
      await expect(button).toBeVisible()
      const before = await headerEdges(component)
      expectOneHeight(before)
      // The names differ in height
      expect(spread(before.nameHeights)).toBeGreaterThan(5)

      // The fields of the edited series get their names in a line of its own:
      // the names of the series and the buttons stay where they were
      await button.click()
      const save = component.locator('thead').getByRole('button', {
        name: /^(Save|Speichern)$/,
      })
      await expect(save).toBeVisible()
      const after = await headerEdges(component)
      expectOneHeight(after)
      expect(Math.abs(after.names[0] - before.names[0])).toBeLessThan(1)
      expect(Math.abs(after.buttons[0] - before.buttons[0])).toBeLessThan(1)
      expect(after.lines[0]).toBeGreaterThan(after.names[0] + 10)
    })
  }

  for (const { title, story, props, edited } of [
    {
      title: 'beside names with more notes',
      story: forecast,
      props: {},
      edited: 'ntu-alpha-hindcast',
    },
    {
      title: 'beside a name of four lines',
      story: columns,
      props: { kind: 'tall' },
      edited: 'short',
    },
  ]) {
    test(`no name moves when editing starts and stops: ${title}`, async ({
      mount,
    }) => {
      const component = await mount(story, { ...props, editable: true })
      const cell = header(component, edited)
      const edit = cell.getByRole('button', { name: /^Edit / })
      await expect(edit).toBeVisible()
      const before = await headerEdges(component)
      const expectSameNames = async () => {
        const { names, lines } = await headerEdges(component)
        expect(spread(lines)).toBeLessThan(1)
        expect(names).toHaveLength(before.names.length)
        for (const name of names) {
          expect(Math.abs(name - before.names[0])).toBeLessThan(1)
        }
      }
      await expectSameNames()

      await edit.click()
      await expect(cell.getByRole('button', { name: 'Save' })).toBeVisible()
      await expectSameNames()

      await cell.getByRole('button', { name: 'Cancel' }).click()
      await expect(edit).toBeVisible()
      await expectSameNames()
    })
  }

  test('the buttons to insert a row stay clear of the first row', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/NonEquidistantRows')
    const thead = component.locator('thead')
    await thead
      .getByRole('button', { name: /^Edit / })
      .first()
      .click()
    const insert = thead.getByRole('button', { name: /^Insert row before/ })
    await expect(insert).toBeVisible()
    const { names, buttons } = await headerEdges(component)
    expect(spread(names)).toBeLessThan(1)
    expect(spread(buttons)).toBeLessThan(1)
    const box = (await insert.boundingBox())!
    const header = (await thead.boundingBox())!
    expect(header.y + header.height - box.y - box.height).toBeGreaterThan(24)
  })

  test('the checkbox for all rows works in the low row of the groups', async ({
    mount,
  }) => {
    const component = await mount(columns, { editable: true, density: 'touch' })
    const thead = component.locator('thead')
    await thead
      .getByRole('button', { name: /^Edit / })
      .first()
      .click()
    const target = thead.locator('.ui-table__check-target')
    const box = (await target.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(43)
    // Also where it reaches into the empty cell under it
    await target.click({ position: { x: box.width / 2, y: box.height - 2 } })
    await expect(thead.getByRole('checkbox')).toBeChecked()
  })

  test('without the buttons, in read-only mode, the names end at one height', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/ReadOnlyMode')
    const names = component.locator('thead .table-column-header')
    await expect(names).toHaveCount(2)
    await expect(
      component.locator('thead .ui-table__actions button'),
    ).toHaveCount(0)
    const boxes = await names.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON()),
    )
    // One takes more lines than the other
    expect(Math.abs(boxes[0].height - boxes[1].height)).toBeGreaterThan(10)
    expect(Math.abs(boxes[0].bottom - boxes[1].bottom)).toBeLessThan(1)
  })

  test('two groups never show the same header, however narrow', async ({
    mount,
    page,
  }) => {
    for (const viewport of [760, 420]) {
      await page.setViewportSize({ width: viewport, height: 400 })
      const component = await mount(columns, {
        kind: 'similar',
        width: `${viewport - 20}px`,
      })
      const groups = component.locator('thead .table-header-name--group')
      await expect(groups).toHaveText([
        'Chlorophyll-a Middle Channel North[mg/l]',
        'Chlorophyll-a Middle Channel South[mg/l]',
      ])
      // All of both names is drawn: the place that differs and the unit
      for (const index of [0, 1]) {
        await component
          .locator('.ui-table__viewport')
          .evaluate(
            (element, toEnd) =>
              (element.scrollLeft = toEnd ? element.scrollWidth : 0),
            index === 1,
          )
        expect(await isTextInCell(groups.nth(index))).toBe(true)
        // On two lines at most: the group is as wide as that needs
        const lines = await groups.nth(index).evaluate((element) => {
          const lineHeight = Number.parseFloat(
            getComputedStyle(element).lineHeight,
          )
          return Math.round(element.getBoundingClientRect().height / lineHeight)
        })
        expect(lines).toBeLessThanOrEqual(2)
      }
      await component.unmount()
    }
  })

  // Names as in many configurations: an id in capitals, without spaces
  const longNames = {
    'capitals without spaces': 'DISCHARGE_WEIRCOMPLEX_NORTHCHANNEL_UPPER',
    '60 characters':
      'DISCHARGE_WEIRCOMPLEX_NORTHCHANNEL_UPPER_REACH_GAUGE_STATION',
    'wide letters': 'WWWWMMMMWWWWMMMMWWWWMMMMWWWWMMMMWWWW',
    'capitals with spaces': 'DISCHARGE WEIR COMPLEX NORTH CHANNEL UPPER',
    lowercase: 'discharge_weircomplex_northchannel_upper',
  }
  for (const [kind, longName] of Object.entries(longNames)) {
    test(`a name is drawn inside its own header: ${kind}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 520, height: 400 })
      const groupNames = [`${longName}_A`, `${longName}_B`]
      const component = await mount(columns, { groupNames, width: '500px' })

      const groups = component.locator('thead .table-header-name--group')
      await expect(groups).toHaveCount(2)
      for (const [index, groupName] of groupNames.entries()) {
        const group = groups.nth(index)
        expect(await isTextInCell(group)).toBe(true)
        // A break adds nothing to the name, to what is read or to a copy
        await expect(group).toHaveAccessibleName(`${groupName} [m3/s]`)
        const texts = await group.evaluate((element) => {
          const selection = globalThis.getSelection()!
          selection.selectAllChildren(element)
          const copied = selection.toString()
          selection.removeAllRanges()
          return {
            copied,
            title: element.querySelector('.table-header-name__text')!
              .textContent,
          }
        })
        expect(texts.title).toBe(groupName)
        // As before: the name and the unit, nothing between or inside them
        expect(texts.copied).toBe(`${groupName}[m3/s]`)
      }
      for (const id of ['g0-c0', 'g0-c1', 'g1-c0', 'g1-c1']) {
        expect(await isTextInCell(name(component, id))).toBe(true)
      }
    })
  }

  test('a long name of a column is drawn inside its own header', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 520, height: 400 })
    const columnNames = [
      'UPPER_SENSOR_WWWWMMMMWWWWMMMM_1',
      'LOWER_SENSOR_WWWWMMMMWWWWMMMM_2',
    ]
    const component = await mount(columns, {
      groupNames: ['FLOW_A', 'FLOW_B'],
      columnNames,
      width: '500px',
    })

    for (const [index, id] of ['g0-c0', 'g0-c1'].entries()) {
      await expect(name(component, id)).toHaveText(columnNames[index])
      // Two lines at most, inside the header; what does not fit is cut off
      const box = await name(component, id).evaluate((element) => {
        const cell = element.closest('th')!.getBoundingClientRect()
        const own = element.getBoundingClientRect()
        const style = getComputedStyle(element)
        return {
          isInCell:
            own.left >= cell.left - 1 &&
            own.right <= cell.right + 1 &&
            own.top >= cell.top - 1 &&
            own.bottom <= cell.bottom + 1,
          lines: (own.height - 2) / Number.parseFloat(style.lineHeight),
          overflow: style.overflow,
        }
      })
      expect(box.isInCell).toBe(true)
      expect(box.lines).toBeLessThanOrEqual(2.1)
      expect(box.overflow).toBe('hidden')
      // The whole name is in the tooltip
      await name(component, id).hover()
      await expect(
        page.getByRole('tooltip').filter({ hasText: columnNames[index] }),
      ).toBeVisible()
      await page.mouse.move(0, 0)
    }
  })

  test('a remark that all series of a group have is only in the full name', async ({
    mount,
    page,
  }) => {
    const component = await mount(columns, { kind: 'remarks' })

    await expect(name(component, 'group-0')).toHaveText('Level[m]')
    await expect(name(component, 'north')).toHaveText('North')
    await name(component, 'north').hover()
    await expect(page.getByRole('tooltip')).toHaveText('Level [1] North [m]')
  })

  test('a header over columns is the header of a group of columns', async ({
    mount,
  }) => {
    const component = await mount(columns)

    await expect(header(component, 'group-0')).toHaveAttribute(
      'scope',
      'colgroup',
    )
    await expect(header(component, 'upstream')).toHaveAttribute('scope', 'col')
    await expect(header(component, 'level')).toHaveAttribute('scope', 'col')
    // The groups of columns that the scope refers to: date, group, singles
    expect(
      await component
        .locator('table > colgroup')
        .evaluateAll((groups) =>
          groups.map((group) => (group as HTMLTableColElement).span),
        ),
    ).toEqual([1, 2, 1, 1, 1, 1, 2])
    await expect(
      component.getByRole('columnheader', {
        name: 'Discharge River North [m3/s]',
      }),
    ).toHaveCount(1)
  })

  test('the values of a column have the same number of decimals', async ({
    mount,
    page,
  }) => {
    const component = await mount(columns)

    expect(await values(component, 'upstream')).toEqual([
      '12.000',
      '12.500',
      '12.250',
      '1234.125',
      '–',
      '-0.500',
    ])
    // Noise of a calculation and exponent notation are shown as they are
    expect(await values(component, 'downstream')).toEqual([
      '3.0',
      '0.30000000000000004',
      '1e-7',
      '2.5',
      '1.5e+21',
      // After its last value: nothing was expected
      '',
    ])
    expect(await values(component, 'rain')).toEqual([
      '0',
      '0',
      '2',
      '4',
      '0',
      '1',
    ])
    const cell = component
      .locator('tbody tr[data-row-id] td[data-column-id="upstream"]')
      .first()
    await expect(cell).toHaveCSS('font-variant-numeric', 'tabular-nums')

    // The tooltip has the value as it was received
    await cell.hover()
    await expect(page.getByRole('tooltip')).toContainText('12 m3/s')
    await expect(page.getByRole('tooltip')).not.toContainText('12.000')
  })

  test('a column keeps its decimals and its width when other data has fewer', async ({
    mount,
  }) => {
    const component = await mount(columns)
    const column = header(component, 'upstream')
    const before = await width(column)

    await component.getByTestId('whole-numbers').click()

    await expect
      .poll(() => values(component, 'upstream'))
      .toEqual(['7.000', '7.000', '7.000', '7.000', '–', '7.000'])
    expect(await width(column)).toBe(before)
  })

  test('the labels of the lines cover no value', async ({ mount }) => {
    const component = await mount(forecast, { width: '520px' })
    const label = component.getByTestId('table-time-line-label-now')
    await expect(label).toBeVisible()

    const overlap = await component.evaluate((root) => {
      const label = root
        .querySelector('[data-testid="table-time-line-label-now"]')!
        .getBoundingClientRect()
      const cells = root.querySelectorAll(
        'tbody td[data-column-id="ntu-alpha-forecast"] .value',
      )
      return [...cells].some((cell) => {
        const value = cell.getBoundingClientRect()
        return value.left < label.right && value.right > label.left
      })
    })
    expect(overlap).toBe(false)
  })

  test('many series scroll under their group next to the date', async ({
    mount,
  }) => {
    const component = await mount(columns, { kind: 'many', width: '800px' })

    await expect(header(component, 'group-0')).toHaveAttribute('colspan', '40')
    await expect(name(component, 'station-1')).toHaveText('01')
    const date = component.locator('tbody td[data-column-id="date"]').first()
    const left = (await date.boundingBox())!.x

    await component
      .locator('.ui-table__viewport')
      .evaluate((element) => (element.scrollLeft = element.scrollWidth))
    await expect(header(component, 'station-40')).toBeInViewport()
    expect((await date.boundingBox())!.x).toBe(left)
  })

  test('the columns are as wide as they need, the room left is at the right', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 480 })
    const component = await mount(columns, {
      groupNames: ['Flow'],
      columnNames: ['North', 'South'],
    })
    await expect(
      component.locator('tbody tr[data-row-id]').first(),
    ).toBeVisible()

    const sizes = await component
      .locator('.ui-table__viewport')
      .evaluate((view) => {
        const headerRows = [...view.querySelectorAll('thead tr')]
        const headers = [...headerRows.at(-1)!.children]
        const row = view.querySelector('tbody tr[data-row-id]')!
        const cell = row.querySelector('td')!
        const table = view.querySelector('table')!
        // The room that is left is drawn at the end of each row
        const rest = getComputedStyle(row, '::after')
        const headerRest = getComputedStyle(headerRows.at(-1)!, '::after')
        const groupRest = getComputedStyle(headerRows[0], '::after')
        return {
          widths: headers.map((item) =>
            Math.round(item.getBoundingClientRect().width),
          ),
          scrolls: view.scrollWidth > view.clientWidth,
          tableWidth: Math.round(table.getBoundingClientRect().width),
          viewWidth: view.clientWidth,
          display: rest.display,
          // The lines and colours of a row and of the header go on in it
          sameLine: rest.borderBottom === getComputedStyle(cell).borderBottom,
          sameColour:
            rest.backgroundColor === getComputedStyle(cell).backgroundColor,
          sameHeader:
            headerRest.backgroundColor ===
            getComputedStyle(headers[0]).backgroundColor,
          // No line at its side that would make it look like a column
          sideLines: rest.borderLeftWidth + rest.borderRightWidth,
          // Nor a loose line under it in the row of the groups
          groupLine: groupRest.borderBottomWidth,
        }
      })
    const [date, north, south] = sizes.widths
    expect(sizes.widths).toHaveLength(3)
    expect(date).toBeLessThan(200)
    expect(north).toBeLessThan(110)
    expect(south).toBeLessThan(110)
    expect(sizes.scrolls).toBe(false)
    expect(sizes.tableWidth).toBe(sizes.viewWidth)
    expect(sizes.display).toBe('table-cell')
    expect(sizes.sameLine).toBe(true)
    expect(sizes.sameColour).toBe(true)
    expect(sizes.sameHeader).toBe(true)
    expect(sizes.sideLines).toBe('0px0px')
    expect(sizes.groupLine).toBe('0px')
    // It is no column: for assistive technology a row has its real cells
    const dataRow = component.locator('tbody tr[data-row-id]').first()
    expect(
      (await dataRow.getByRole('cell').count()) +
        (await dataRow.getByRole('gridcell').count()) +
        (await dataRow.getByRole('rowheader').count()),
    ).toBe(3)
    for (const headerRow of await component.locator('thead tr').all()) {
      await expect(headerRow.getByRole('columnheader')).toHaveCount(
        await headerRow.locator('th').count(),
      )
    }
    const tree = await dataRow.ariaSnapshot()
    expect(tree.match(/cell/g)).toHaveLength(3)
  })

  test('columns that need more than the table has scroll sideways', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 480 })
    const component = await mount(columns, {
      groupNames: ['Flow', 'Level', 'Rain', 'Tide'],
      columnNames: Array.from({ length: 10 }, (_, index) => `S${index}`),
    })
    await expect(
      component.locator('tbody tr[data-row-id]').first(),
    ).toBeVisible()
    const sizes = await component
      .locator('.ui-table__viewport')
      .evaluate((view) => {
        const table = view.querySelector('table')!
        const last = [...view.querySelectorAll('thead tr:last-child th')].at(
          -1,
        )!
        return {
          scrolls: view.scrollWidth > view.clientWidth,
          // Nothing is left after the last column
          rest:
            table.getBoundingClientRect().right -
            last.getBoundingClientRect().right,
        }
      })
    expect(sizes.scrolls).toBe(true)
    expect(Math.round(sizes.rest)).toBe(0)
  })

  test('a table without data shows its columns', async ({ mount }) => {
    const component = await mount(columns, { kind: 'empty' })

    await expect(name(component, 'group-0')).toHaveText('Level Station[m]')
    await expect(name(component, 'a')).toHaveText('North')
    await expect(name(component, 'b')).toHaveText('South')
    await expect(component.locator('tbody tr[data-row-id]')).toHaveCount(0)
  })
})
