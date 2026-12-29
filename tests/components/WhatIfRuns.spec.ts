import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const rows = 'tasksdisplay/WhatIfRuns'

test('tells in words how each scenario is doing', async ({ mount }) => {
  const component = await mount(`${rows}/Usual`)
  const list = component.getByRole('list', { name: 'Sent scenarios' })
  const [ready, running, partly] = [0, 1, 2].map((index) =>
    list.getByRole('listitem').nth(index),
  )
  await expect(ready).toContainText(
    /Spill north.*T0 .*\d\d:\d\d.*Ready .*\d\d:\d\d/,
  )
  await expect(ready.getByRole('button', { name: 'Details' })).toHaveCount(0)
  await expect(running).toContainText('Running')
  await expect(running).toContainText(/about [34] min left/)
  await expect(running.getByRole('progressbar')).toBeVisible()
  await expect(running.getByRole('button')).toHaveCount(1)
  await expect(partly).toContainText('Partly successful')
  await expect(
    partly.getByRole('button', { name: 'Show result: Spill south' }),
  ).toBeVisible()

  await partly.getByRole('button', { name: 'Details: Spill south' }).click()
  await expect(component.getByTestId('opened')).toContainText(
    '"shownRun":{"taskRunId":"run-Spill south"',
  )
  await expectNoViolations(component.page())
})

test('tells it also without an expected time or an end', async ({ mount }) => {
  const component = await mount(`${rows}/OtherStates`)
  const row = (name: string) =>
    component.getByRole('listitem').filter({ hasText: name })
  await expect(row('Just sent')).toContainText('Submitted')
  await expect(row('No expected time')).toContainText('Running 3 min')
  await expect(row('No expected time').getByRole('progressbar')).toHaveCount(0)
  await expect(row('Slow')).toContainText(
    /Running 1 h 1[56] min.*longer than expected/,
  )
  await expect(row('In vain')).toContainText('Failed')
  await expect(
    row('In vain').getByRole('button', { name: 'Show result' }),
  ).toHaveCount(0)
  await expect(
    row('In vain').getByRole('button', { name: 'Details' }),
  ).toBeVisible()
  await expect(row('Cancelled')).toContainText('Terminated')
  await expect(row('Removed')).toContainText('No longer known by FEWS')
})

test('no answer is not a failed run', async ({ mount }) => {
  const component = await mount(`${rows}/Offline`)
  for (const index of [0, 1]) {
    const row = component.getByRole('listitem').nth(index)
    await expect(row).toContainText(/Status not known since .*\d\d:\d\d/)
    await expect(row).not.toContainText('Failed')
  }
})

test('removing a row leaves the focus in the list', async ({ mount, page }) => {
  const component = await mount(`${rows}/Usual`)
  const remove = (name: string) =>
    component.getByRole('button', { name: `Remove ${name} from this list` })
  await remove('Spill north').focus()
  await page.keyboard.press('Enter')
  await expect(component.getByRole('listitem')).toHaveCount(2)
  await expect(remove('Spill harbour')).toBeFocused()
})

for (const width of [390, 450]) {
  test(`fits in ${width} px`, async ({ mount, page }) => {
    await page.setViewportSize({ width, height: 900 })
    const component = await mount(`${rows}/OtherStates`, { density: 'touch' })
    await expect(component.getByRole('listitem')).toHaveCount(7)
    const list = component.getByRole('list')
    expect(
      await list.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0)
    for (const button of await component.getByRole('button').all()) {
      const box = (await button.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(width)
    }
  })
}

const template = {
  id: 'template',
  name: 'Template',
  properties: [{ id: 'level', type: 'number', name: 'Level', defaultValue: 2 }],
}

const otherTemplate = { ...template, id: 'other', name: 'Other' }

interface Server {
  posted: string[]
  /** What-if scenarios that arrived */
  scenarios: string[]
  /** How long the post of a scenario takes, in ms */
  scenarioDelay: number
  taskStatus: string
  runStatus: string
  /** The status of the answer, or no answer at all */
  failPost: false | number | 'abort'
  /** How long a post takes, in ms */
  delay: number
  /** Posts that arrived, also those that fail */
  received: number
}

/** A web service with one template; the test says how the run is doing */
async function mockWebservice(page: Page): Promise<Server> {
  const server: Server = {
    posted: [],
    scenarios: [],
    scenarioDelay: 0,
    taskStatus: 'P',
    runStatus: 'running',
    failPost: false,
    delay: 0,
    received: 0,
  }
  await page.route('**/test-fews/**', async (route) => {
    const request = route.request()
    const { pathname, search } = new URL(request.url())
    if (request.method() === 'POST') {
      if (pathname.includes('whatifscenarios')) {
        server.scenarios.push(
          decodeURIComponent(search) + (request.postData() ?? ''),
        )
        await new Promise((resolve) =>
          setTimeout(resolve, server.scenarioDelay),
        )
        return route.fulfill({ json: { id: 'scenario' } })
      }
      server.received++
      await new Promise((resolve) => setTimeout(resolve, server.delay))
      if (server.failPost === 'abort') return route.abort()
      if (server.failPost) return route.fulfill({ status: server.failPost })
      server.posted.push(search + (request.postData() ?? ''))
      return route.fulfill({ body: `task-${server.posted.length}` })
    }
    if (pathname.includes('whatiftemplates')) {
      return route.fulfill({
        json: { whatIfTemplates: [template, otherTemplate] },
      })
    }
    if (pathname.includes('whatifscenarios')) {
      return route.fulfill({ json: { whatIfScenarioDescriptors: [] } })
    }
    if (pathname.includes('forecasttimes')) {
      return route.fulfill({
        json: {
          selectedTimeZero: '2026-01-01T00:00:00Z',
          previousTimeZeros: ['2025-12-31T00:00:00Z'],
          nextTimeZeros: [],
          valid: true,
        },
      })
    }
    if (pathname.includes('taskrunstatus')) {
      const hasRun = server.taskStatus !== 'P'
      return route.fulfill({
        json: { code: server.taskStatus, taskRunId: hasRun ? 'run' : null },
      })
    }
    if (pathname.includes('taskruns')) {
      const run = {
        id: 'run',
        workflowId: 'workflow',
        status: server.runStatus,
        current: false,
        time0: '2026-01-01T00:00:00Z',
        dispatchTime: '2026-01-01T00:01:00Z',
        completionTime: '2026-01-01T00:02:00Z',
      }
      return route.fulfill({ json: { taskRuns: [run] } })
    }
    return route.fulfill({ status: 404 })
  })
  return server
}

test.describe('the form', () => {
  test('sends the same values once', async ({ mount, page }) => {
    const server = await mockWebservice(page)
    const component = await mount('tasksdisplay/WhatIfDisplay/Default')
    const submit = component.getByRole('button', { name: 'Submit' })
    const description = component.getByRole('textbox', {
      name: 'Task run description',
    })
    await expect(description).toHaveAccessibleDescription(
      'Tells this run apart later',
    )
    await description.fill('Spill north')
    await submit.dblclick()
    await expect(submit).toBeDisabled()
    await expect(component.getByText('Sent. Change a value, or')).toBeVisible()
    await expect(component.getByRole('listitem')).toContainText(
      /Spill north.*Submitted/,
    )
    expect(server.posted).toHaveLength(1)

    // The description does not change the result
    await description.fill('Another name')
    await expect(submit).toBeDisabled()

    const level = component.getByRole('textbox', { name: 'Level*' })
    await level.fill('3')
    await level.blur()
    await expect(submit).toBeEnabled()
    await level.fill('2')
    await level.blur()
    await expect(submit).toBeDisabled()

    await page.waitForTimeout(1100)
    await component.getByRole('button', { name: 'run again' }).dblclick()
    await expect(component.getByRole('listitem')).toHaveCount(2)
    expect(server.posted).toHaveLength(2)
  })

  test('can be sent again after a failed post or run', async ({
    mount,
    page,
  }) => {
    const server = await mockWebservice(page)
    server.failPost = 500
    const component = await mount('tasksdisplay/WhatIfDisplay/Default')
    const submit = component.getByRole('button', { name: 'Submit' })
    await expect(submit).toBeEnabled()
    await submit.click()
    await expect(submit).toBeEnabled()
    await expect(component.getByRole('listitem')).toHaveCount(0)

    // Not within a second after the answer
    await page.waitForTimeout(1100)
    server.failPost = false
    server.taskStatus = 'F'
    server.runStatus = 'failed'
    await submit.click()
    await expect(component.getByRole('listitem')).toContainText('Failed')
    await expect(submit).toBeEnabled()
  })

  test('can be sent again with another T0', async ({ mount, page }) => {
    await mockWebservice(page)
    const component = await mount('tasksdisplay/WhatIfDisplay/Default', {
      hideTimeZeroSelect: false,
    })
    const submit = component.getByRole('button', { name: 'Submit' })
    await submit.click()
    await expect(submit).toBeDisabled()
    await page.route('**/forecasttimes**', (route) =>
      route.fulfill({
        json: {
          selectedTimeZero: '2025-12-31T00:00:00Z',
          // The form can ask again by itself before the click
          previousTimeZeros: ['2025-12-31T00:00:00Z'],
          valid: true,
        },
      }),
    )
    await component.getByRole('button', { name: 'Previous time zero' }).click()
    await expect(submit).toBeEnabled()
  })

  test('shows the result, and keeps the row after a reload', async ({
    mount,
    page,
  }) => {
    const server = await mockWebservice(page)
    server.taskStatus = 'C'
    server.runStatus = 'completed fully successful'
    const component = await mount('tasksdisplay/WhatIfDisplay/Default', {
      display: 'TopologyReports',
    })
    await component.getByRole('button', { name: 'Submit' }).click()
    const row = component.getByRole('listitem')
    await expect(row).toContainText(/Template \d\d:\d\d.*Ready/)
    await row.getByRole('button', { name: 'Show result' }).click()
    await expect(row).toContainText('Open the map or the charts to see it.')

    await page.reload()
    const again = await mount('tasksdisplay/WhatIfDisplay/Default')
    await expect(again.getByRole('listitem')).toContainText(/Template.*Ready/)
  })

  test('sends what was filled in at the press', async ({ mount, page }) => {
    const server = await mockWebservice(page)
    server.scenarioDelay = 3000
    const component = await mount('tasksdisplay/WhatIfDisplay/Default', {
      hideTimeZeroSelect: false,
      hasOther: true,
    })
    const description = component.getByRole('textbox', {
      name: 'Task run description',
    })
    const submit = component.getByRole('button', { name: 'Submit' })
    await description.fill('first')
    await submit.click()
    await expect.poll(() => server.scenarios.length).toBe(1)

    await page.route('**/forecasttimes**', (route) =>
      route.fulfill({
        json: {
          selectedTimeZero: '2025-12-31T00:00:00Z',
          previousTimeZeros: ['2025-12-31T00:00:00Z'],
          valid: true,
        },
      }),
    )
    await description.fill('second')
    await component.getByRole('button', { name: 'Previous time zero' }).click()
    await component.getByRole('combobox').first().click()
    await page.getByRole('option', { name: 'Other' }).click()
    const level = component.getByRole('textbox', { name: 'Level*' })
    await level.fill('3')
    await level.blur()
    expect(server.posted).toHaveLength(0)

    const row = component.getByRole('listitem')
    await expect(row).toContainText(/first.*T0 1 Jan/)
    expect(server.scenarios).toHaveLength(1)
    expect(server.scenarios[0]).toContain('whatIfTemplateId=template')
    expect(server.scenarios[0]).toContain('property(level)=2')
    expect(server.posted).toHaveLength(1)
    const sent = new URLSearchParams(server.posted[0])
    expect(sent.get('workflowId')).toBe('workflow')
    expect(sent.get('timeZero')).toBe('2026-01-01T00:00:00Z')
    expect(sent.get('description')).toBe('first')
    // What the form has now was not sent
    await expect(submit).toBeEnabled()
  })

  for (const [failure, mayHaveStarted] of [
    ['abort', true],
    [504, true],
    [400, false],
  ] as const) {
    test(`says whether the run may have started, ${failure}`, async ({
      mount,
      page,
    }) => {
      const server = await mockWebservice(page)
      server.failPost = failure
      const component = await mount('tasksdisplay/WhatIfDisplay/Default')
      await component.getByRole('button', { name: 'Submit' }).click()
      const messages = component.getByTestId('messages')
      await expect(messages).toContainText(
        mayHaveStarted
          ? 'The run may have started: check the Task overview'
          : 'Fetch Error',
      )
      if (!mayHaveStarted) {
        await expect(messages).not.toContainText('may have started')
      }
      expect(server.received).toBe(1)
    })
  }

  for (const width of [420, 1200]) {
    test(`an impatient click sends nothing more, ${width} px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 260 })
      const server = await mockWebservice(page)
      server.delay = 1500
      const component = await mount('tasksdisplay/WhatIfDisplay/Default')
      const submit = component.getByRole('button', { name: 'Submit' })
      await expect(submit).toBeEnabled()
      await submit.scrollIntoViewIfNeeded()
      const box = (await submit.boundingBox())!
      await submit.click()
      const again = component.getByRole('button', { name: 'run again' })
      await expect(again).toBeVisible()
      // Everywhere where Submit was
      for (const part of [0.1, 0.5, 0.7, 0.9]) {
        await page.mouse.click(box.x + box.width * part, box.y + box.height / 2)
      }
      await again.click()
      await page.waitForTimeout(300)
      expect(server.received).toBe(1)
    })
  }

  test('a key that is held sends once', async ({ mount, page }) => {
    const server = await mockWebservice(page)
    // Longer than the pause between two presses
    server.delay = 1200
    const component = await mount('tasksdisplay/WhatIfDisplay/Default')
    const submit = component.getByRole('button', { name: 'Submit' })
    await expect(submit).toBeEnabled()
    // Playwright repeats a key that is pressed again before it is released
    async function hold(key: string) {
      for (let count = 0; count < 35; count++) {
        await page.keyboard.down(key)
        await page.waitForTimeout(100)
      }
      await page.keyboard.up(key)
    }

    server.failPost = 500
    await submit.focus()
    await hold('Enter')
    expect(server.received).toBe(1)
    await page.waitForTimeout(1100)
    server.failPost = false
    await hold(' ')
    // Space presses a button when it is released
    await expect.poll(() => server.received).toBe(2)

    await component.getByRole('button', { name: 'run again' }).focus()
    await page.waitForTimeout(1100)
    await hold('Enter')
    expect(server.received).toBe(3)
    await expect(component.getByRole('listitem')).toHaveCount(2)
  })

  test('is still sending when it is opened again', async ({ mount, page }) => {
    const server = await mockWebservice(page)
    server.delay = 1500
    const component = await mount('tasksdisplay/WhatIfDisplay/Default')
    const submit = component.getByRole('button', { name: 'Submit' })
    await submit.click()
    await expect.poll(() => server.received).toBe(1)
    // The mount of the test loads the page again, this one keeps the stores
    const open = (story: string) =>
      page.evaluate((id) => (window as any).mount({ story: id }), story)
    await open('ui/alert/UiAlert/Alerts')
    await expect(submit).toHaveCount(0)
    await open('tasksdisplay/WhatIfDisplay/Default')
    await expect(submit).toBeVisible()
    await expect(component.getByText('Sent. Change a value, or')).toBeVisible()
    await expect(submit).toBeDisabled()
    const again = component.getByRole('button', { name: 'run again' })
    await expect(again).toBeDisabled()
    await expect(component.getByRole('listitem')).toHaveCount(1)
    // An impatient click, just after the answer
    await again.click()
    await page.waitForTimeout(300)
    expect(server.received).toBe(1)
  })

  test('tells that it was sent, and keeps the focus', async ({
    mount,
    page,
  }) => {
    await mockWebservice(page)
    const component = await mount('tasksdisplay/WhatIfDisplay/Default')
    const told = component.locator('output').filter({ hasNotText: 'T0' }).last()
    await expect(told).toBeAttached()
    await expect(told).toBeEmpty()
    await component.getByRole('button', { name: 'Submit' }).click()
    await expect(told).toHaveText(/Sent. Change a value, or\s+run again/)

    await component.getByRole('button', { name: /^Remove/ }).focus()
    await page.keyboard.press('Enter')
    await expect(component.locator('form')).toBeFocused()
  })
})
