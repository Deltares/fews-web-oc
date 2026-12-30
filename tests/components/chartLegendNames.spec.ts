import { expect, test, type Page } from '@playwright/test'
import { useFingers } from './fingers'
import { mockCharts, NOW } from './lowWindowMocks'

/** What stays of the names in a narrow legend, and of its rows after a turn */

const story = 'charts/v5/ChartLegendV5/DisplayLegend'
const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 20)
const colors = ['#1e88e5', '#b71c1c', '#2e7d32']
const shots = process.env.TOUCH_SHOTS

test.use({ hasTouch: true, isMobile: true, reuseContext: false } as never)
test.use({ viewport: { width: 390, height: 844 } })

/** Series of the same hours; each with its unit, so without one there is none */
async function display(page: Page, names: [string, string?][]) {
  await page.route('**/story-fews/**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('locationIds')!
    const at = (hour: number) => {
      const time = new Date(START + hour * HOUR).toISOString()
      return { date: time.slice(0, 10), time: time.slice(11, 19) }
    }
    return route.fulfill({
      json: {
        timeSeries: [
          {
            header: {
              stationName: key,
              parameterId: 'H',
              moduleInstanceId: 'module',
              units: names[Number(key.slice(1))][1] ?? 'm',
              missVal: '-999',
              startDate: at(0),
              endDate: at(168),
            },
            events: Array.from({ length: 169 }, (_, hour) => ({
              ...at(hour),
              value: (Number(key.slice(1)) + hour / 100).toFixed(2),
              flag: '0',
            })),
          },
        ],
      },
    })
  })
  return names.map(([legend], index) => ({
    request: `s${index}`,
    legend,
    type: 'line',
    lineStyle: 'solid',
    color: colors[index],
    yAxis: { axisPosition: 'left', axisLabel: 'Level' },
  }))
}

async function shoot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` })
}

const legend = (page: Page) => page.locator('.chart-v5 .chart-legend').first()
const entries = (page: Page) =>
  legend(page).locator('button[data-legend-entry]')
const values = (page: Page) => legend(page).locator('[data-legend-value]')
const line = (page: Page) =>
  page.locator('.chart-v5 [data-layer="crosshair"]').first()
const tooltip = (page: Page) => page.locator('.fews-chart-tooltip:visible')

/** Once the layout is done, which takes a few frames after the chart is there */
async function settle(page: Page) {
  const plot = page
    .locator('.chart-v5 .chart-container > svg > rect:not([data-layer])')
    .first()
  await expect(plot).toBeVisible()
  await expect(entries(page).first()).toBeVisible()
  const read = async () =>
    JSON.stringify([
      await plot.boundingBox(),
      await legend(page).boundingBox(),
      await legend(page).textContent(),
    ])
  let state = await read()
  await expect(async () => {
    const previous = state
    await page.waitForTimeout(150)
    state = await read()
    expect(state).toBe(previous)
  }).toPass()
  return (await plot.boundingBox())!
}

/** A tap in the plot, clear of a legend that is at its top */
async function read(page: Page) {
  const box = await settle(page)
  const fingers = await useFingers(page)
  await fingers.down({
    x: box.x + 0.9 * box.width,
    y: box.y + 0.9 * box.height,
  })
  // It rests before it lifts
  await page.waitForTimeout(200)
  await fingers.up()
  await expect(line(page)).toBeVisible()
  await settle(page)
}

/** What the legend shows of each name, and the room that it has for it */
const readNames = (page: Page) =>
  entries(page).evaluateAll((buttons) =>
    buttons.map((button) => {
      const start = button.querySelector<HTMLElement>('[data-legend-name]')!
      const whole = start.parentElement!
      const end = start.nextElementSibling?.textContent?.trim()
      // Cut off at its end, the name is one piece, of which it is the last word
      const lastWord = end ?? start.textContent.split(' ').at(-1)!
      const context = document.createElement('canvas').getContext('2d')!
      context.font = getComputedStyle(start).font
      const widthOf = (text: string) => context.measureText(text).width
      return {
        start: start.textContent,
        end,
        room: whole.getBoundingClientRect().width,
        startRoom: start.getBoundingClientRect().width,
        // Cut off by the browser, or after a whole word
        isCut:
          start.scrollWidth > start.clientWidth ||
          start.classList.contains('shortened'),
        fourLetters: widthOf(`${start.textContent.slice(0, 4)}…`),
        twoLetters: widthOf(`${start.textContent.slice(0, 2)}…`),
        ellipsisAndEnd: widthOf(`… ${lastWord}`),
      }
    }),
  )

const GAUGE = 'Rain/Snow gauge at the northern station'
const RADAR = 'Radar at the southern station'

test('a finger on a legend on the plot keeps the names, else has the tooltip', async ({
  mount,
  page,
}) => {
  // Each width is a new page
  test.slow()
  const items = await display(page, [[GAUGE], [RADAR]])
  const ways = new Set<string>()
  for (let width = 200; width <= 380; width += 30) {
    await mount(story, {
      items,
      width: `${width}px`,
      height: '300px',
      density: 'touch',
      placement: 'upper left',
    })
    await settle(page)
    const before = {
      box: await legend(page).boundingBox(),
      text: await legend(page).textContent(),
    }
    await read(page)
    await shoot(page, `plot-${width}`)
    if ((await values(page).count()) === 0) {
      ways.add('tooltip')
      // As it was without the line
      expect(await legend(page).boundingBox(), `at ${width}`).toEqual(
        before.box,
      )
      await expect(legend(page)).toHaveText(before.text!)
      await expect(tooltip(page)).toContainText(GAUGE)
      await expect(tooltip(page)).toContainText(RADAR)
    } else {
      ways.add('legend')
      for (const name of await readNames(page)) {
        // Both end in "station", so their starts are what stays
        expect(name.end, `at ${width}`).toBeUndefined()
        expect(name.start).toMatch(/^Rad|^Rain/)
        expect(name.room).toBeGreaterThanOrEqual(name.fourLetters - 1)
      }
      await expect(tooltip(page)).toHaveCount(0)
    }
  }
  expect([...ways].sort()).toEqual(['legend', 'tooltip'])
})

test('the values come back to the legend on the plot in a wider window', async ({
  mount,
  page,
}) => {
  const items = await display(page, [[GAUGE], [RADAR]])
  await page.setViewportSize({ width: 250, height: 700 })
  await mount(story, {
    items,
    width: '100%',
    height: '300px',
    density: 'touch',
    placement: 'upper left',
  })
  await read(page)
  await expect(values(page)).toHaveCount(0)
  await expect(tooltip(page)).toContainText(GAUGE)

  await page.setViewportSize({ width: 700, height: 390 })
  await expect(values(page)).toHaveCount(2)
  await expect(tooltip(page)).toHaveCount(0)
})

for (const [kind, names] of [
  ['another', ['Water level observed', 'Water level forecast']],
  ['the same', ['Water level observed', 'Discharge observed']],
] as const) {
  test(`an end of a name with ${kind} end as the next one`, async ({
    mount,
    page,
  }) => {
    // The third has another unit, so there is no title
    const items = await display(page, [
      [names[0]],
      [names[1]],
      ['Rainfall at the weir', 'mm'],
    ])
    let withEnd = 0
    let cutThoughEndFits = 0
    await mount(story, {
      items,
      width: '100%',
      height: '200px',
      selected: '2026-12-21T00:00:00Z',
    })
    // The chart is as wide as the window, without its frame
    for (let width = 210; width <= 330; width += 8) {
      await page.setViewportSize({ width, height: 700 })
      await settle(page)
      await shoot(page, `ends-${kind}-${width}`)
      for (const name of await readNames(page)) {
        if (!name.isCut) continue
        if (name.end) {
          withEnd++
          // Of an end that tells nothing, two letters are before it
          if (kind === 'the same') {
            expect(name.startRoom, `at ${width}`).toBeGreaterThanOrEqual(
              name.twoLetters - 1,
            )
          }
        } else if (name.room > name.ellipsisAndEnd + 1) {
          cutThoughEndFits++
        }
      }
    }
    if (kind === 'another') {
      // The end stays as long as it fits, and tells the two apart
      expect(withEnd).toBeGreaterThan(0)
      expect(cutThoughEndFits).toBe(0)
    } else {
      // The start stays instead
      expect(cutThoughEndFits).toBeGreaterThan(0)
    }
  })
}

test('turning with a reading line gives the legend the rows of its width', async ({
  mount,
  page,
}) => {
  const items = await display(page, [
    ['Water level observed at the upstream gauge'],
    ['Water level forecast of the newest run'],
  ])
  await mount(story, {
    items,
    width: '100%',
    height: '300px',
    density: 'touch',
  })
  const rows = async () =>
    new Set(
      await entries(page).evaluateAll((buttons) =>
        buttons.map((button) => Math.round(button.getBoundingClientRect().top)),
      ),
    ).size
  await settle(page)
  expect(await rows()).toBe(2)
  await read(page)

  await page.setViewportSize({ width: 844, height: 390 })
  await expect(entries(page)).toHaveCount(2)
  await expect.poll(rows).toBe(1)
  await settle(page)
  const [list, entry] = await Promise.all([
    legend(page).getByRole('toolbar').boundingBox(),
    entries(page).first().boundingBox(),
  ])
  // No room of the second row is left
  expect(list!.height).toBeLessThan(1.5 * entry!.height)
  await expect(line(page)).toBeVisible()
  await shoot(page, 'turned-rows')
})

test('turning with a reading line puts the title beside the series', async ({
  mount,
  page,
}) => {
  await page.clock.install({ time: NOW })
  await mockCharts(page)
  await mount('layouts/DefaultLayout/Page', {
    start: '/topology/t/node/inland/real-series',
  })
  const isBeside = () =>
    legend(page).evaluate((element) => {
      const middle = (selector: string) => {
        const box = element.querySelector(selector)!.getBoundingClientRect()
        return box.top + box.height / 2
      }
      return (
        Math.abs(
          middle('.chart-legend-title') - middle('[data-legend-entry]'),
        ) < 6
      )
    })
  await read(page)
  expect(await isBeside()).toBe(false)

  await page.setViewportSize({ width: 844, height: 390 })
  await expect.poll(isBeside).toBe(true)
  await expect(line(page)).toBeVisible()
  await shoot(page, 'turned-title')
})
