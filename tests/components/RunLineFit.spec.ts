import { test, expect } from '@playwright/test'

const story = 'timeseries/RunLine/Line'

interface Measurement {
  width: number
  /** What is wrong at this width, empty when nothing is */
  problems: string[]
  /** More than one line */
  wrapped: boolean
  /** The texts of the parts that are shown */
  parts: string[]
}

/**
 * Sets the line to each width and looks at where its parts are: every part
 * inside the line, no part over another, T0 and the age whole.
 */
async function measure(widths: number[]): Promise<Measurement[]> {
  const frame = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  const names = ['index', 'name', 't0', 'age', 'status', 'more', 'newer']
  const selector = names
    .map((name) => `[data-testid="run-line-${name}"]`)
    .join(',')
  const wrapper = document.querySelector<HTMLElement>('[data-testid="width"]')!
  const line = wrapper.querySelector<HTMLElement>('[data-testid="run-line"]')!
  const row = line.firstElementChild as HTMLElement
  const results: Measurement[] = []

  for (const width of widths) {
    wrapper.style.width = `${width}px`
    await frame()
    await frame()
    await frame()

    const bounds = row.getBoundingClientRect()
    const parts = [...row.querySelectorAll<HTMLElement>(selector)]
      .map((element) => ({
        name: element.dataset.testid!.replace('run-line-', ''),
        element,
        box: element.getBoundingClientRect(),
      }))
      // Not what is only there for screen readers
      .filter(({ box }) => box.width > 1 && box.height > 1)
    const problems: string[] = []
    for (const { name, box, element } of parts) {
      if (box.left < bounds.left - 0.5 || box.right > bounds.right + 0.5) {
        problems.push(`${name} is outside the line`)
      }
      if (
        (name === 't0' || name === 'age') &&
        element.scrollWidth > element.clientWidth
      ) {
        problems.push(`${name} is cut off`)
      }
    }
    parts.forEach((a, index) => {
      for (const b of parts.slice(index + 1)) {
        const x =
          Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
        const y =
          Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
        if (x > 0.5 && y > 0.5) {
          problems.push(`${a.name} is over ${b.name} by ${Math.round(x)} px`)
        }
      }
    })
    // An entry cuts off what it has no room for
    for (const entry of row.querySelectorAll('[data-run-entry]')) {
      if (entry.scrollWidth > entry.clientWidth) {
        problems.push('an entry is cut off')
      }
    }
    if (!parts.some(({ name }) => name === 't0')) problems.push('no T0')
    if (!parts.some(({ name }) => name === 'age')) problems.push('no age')
    const middles = parts.map(({ box }) => (box.top + box.bottom) / 2)
    results.push({
      width,
      problems,
      // Parts of one line have their middle at the same height
      wrapped: Math.max(...middles) - Math.min(...middles) > 8,
      parts: parts.map(({ name, element }) =>
        name === 'more' || name === 'newer'
          ? `${name}:${element.innerText.trim()}`
          : name,
      ),
    })
  }
  return results
}

const widths = Array.from({ length: 99 }, (_, step) => 320 + step * 10)

interface Case {
  runs: 'single' | 'two' | 'many'
  newerRun: boolean
  longNames: boolean
  locale: string
  density: string
  missing?: string
}

const cases: Case[] = []
for (const locale of ['en-GB', 'de']) {
  for (const runs of ['two', 'many'] as const) {
    for (const newerRun of [false, true]) {
      for (const longNames of [false, true]) {
        cases.push({ runs, newerRun, longNames, locale, density: 'compact' })
      }
    }
  }
  for (const missing of ['gone', 'several']) {
    const line = { newerRun: true, longNames: true, locale, missing }
    cases.push({ runs: 'two', ...line, density: 'compact' })
  }
  // The most there is to show, with the larger controls for touch
  cases.push(
    { runs: 'many', newerRun: true, longNames: true, locale, density: 'touch' },
    {
      runs: 'single',
      newerRun: true,
      longNames: true,
      locale,
      density: 'compact',
    },
  )
}

// A window below this width can need a second line for the least there is
// to show; from this width on the line is one line
const ONE_LINE_FROM: Record<string, number> = { compact: 440, touch: 500 }
const runCount = { single: 1, two: 2, many: 2 }
const runText = { single: 'one run', two: 'two runs', many: 'four runs' }

for (const testCase of cases) {
  const { runs, newerRun, longNames, locale, density, missing } = testCase
  const name = [
    runText[runs],
    newerRun ? 'with the link' : 'without the link',
    longNames ? 'long names' : 'short names',
    locale,
    density,
    ...(missing ? [`${missing} missing`] : []),
  ].join(', ')

  test(`nothing is over something else or cut off: ${name}`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1400, height: 400 })
    const component = await mount(story, {
      case: runs,
      newerRun,
      longNames,
      locale,
      density,
      missing,
    })
    const status = locale === 'de' ? 'Aktuell' : 'Current'
    await expect(component.getByTestId('run-line-status').first()).toHaveText(
      status,
    )

    const results = await page.evaluate(measure, widths)
    if (process.env.RUN_LINE_FIT) {
      console.log(
        name,
        results
          .filter(
            (result, index) =>
              index === 0 ||
              result.parts.join() !== results[index - 1].parts.join() ||
              result.wrapped !== results[index - 1].wrapped,
          )
          .map(
            (result) =>
              `${result.width}${result.wrapped ? ' (two lines)' : ''}: ${result.parts.join(' ')}`,
          ),
      )
    }
    const wrong = results
      .filter((result) => result.problems.length > 0)
      .map((result) => `${result.width} px: ${result.problems.join('; ')}`)
    expect(wrong).toEqual([])

    const twoLines = results
      .filter((result) => result.wrapped)
      .map((result) => result.width)
    expect(twoLines.filter((width) => width >= ONE_LINE_FROM[density])).toEqual(
      [],
    )

    // The words for missing runs leave two runs in full no room at any width
    if (missing) return

    // With room there is nothing to leave out; the larger controls for
    // touch need more than this for two runs in full
    const widest = results.at(-1)!.parts
    const inFull = density === 'touch' ? 1 : runCount[runs]
    expect(widest.filter((part) => part === 'name')).toHaveLength(inFull)
    expect(widest.filter((part) => part === 't0')).toHaveLength(inFull)
    // And it comes back when the window gets wider again
    const [narrow] = await page.evaluate(measure, [320])
    const [wide] = await page.evaluate(measure, [1300])
    expect(narrow.parts).not.toEqual(widest)
    expect(wide.parts).toEqual(widest)
  })
}
