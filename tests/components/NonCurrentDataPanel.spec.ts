import { expect, test, type Page } from '@playwright/test'

const story = 'components/compare/NonCurrentDataPanel/Picked'

function taskRun(id: string, description: string, current: boolean) {
  return {
    id,
    forecast: true,
    current,
    status: 'completed fully successful',
    workflowId: 'wf-forecast',
    time0: '2026-01-01T06:00:00Z',
    dispatchTime: '2026-01-01T06:05:00Z',
    completionTime: '2026-01-01T06:15:00Z',
    outputStartTime: '2026-01-01T00:00:00Z',
    outputEndTime: '2026-01-03T00:00:00Z',
    user: 'alice',
    description,
    fssId: 'fss-1',
  }
}

/** What FEWS has in the period of the list, and whether it can be asked */
async function mockWebService(page: Page, taskRuns: object[]) {
  const fews = { isDown: false }
  await page.route('**/test-fews/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/taskruns')) {
      if (fews.isDown) return route.fulfill({ status: 500, body: 'Error' })
      return route.fulfill({ json: { taskRuns } })
    }
    if (path.endsWith('/workflows')) {
      const workflows = [{ id: 'wf-forecast', name: 'Forecast workflow' }]
      return route.fulfill({ json: { workflows } })
    }
    if (path.endsWith('/moduleruntimes')) {
      return route.fulfill({ json: { moduleRunTimes: [] } })
    }
    return route.fulfill({ json: { whatIfTemplates: [] } })
  })
  return fews
}

test('a picked run outside the period can still be removed', async ({
  mount,
  page,
}) => {
  await mockWebService(page, [taskRun('current', 'Latest forecast', true)])
  const component = await mount(story)
  await expect(component.getByText('Latest forecast').first()).toBeVisible()
  await expect(component.getByText('Picked earlier').first()).toBeVisible()

  const box = component.getByRole('checkbox', {
    checked: true,
    disabled: false,
  })
  await box.click()
  await expect(component.getByRole('status').last()).toHaveText('none')
  await expect(component.getByText('Picked earlier')).toHaveCount(0)
})

test('a picked run that became current can still be removed', async ({
  mount,
  page,
}) => {
  await mockWebService(page, [taskRun('picked', 'Picked earlier', true)])
  const component = await mount(story)
  // The panel renews the copy, so the run is under the current ones
  await expect(
    component.getByRole('button', { name: 'Current (default view)' }),
  ).toBeVisible()

  const box = component.getByRole('checkbox', { name: 'Visualize in charts' })
  await expect(box).toBeChecked()
  await box.click()
  await expect(component.getByRole('status').last()).toHaveText('none')
  // Still shown, as the current run, and nothing to remove
  await expect(box).toBeChecked()
  await expect(box).toBeDisabled()
})

test('says that a refresh failed, and keeps the list', async ({
  mount,
  page,
}) => {
  const fews = await mockWebService(page, [
    taskRun('current', 'Latest forecast', true),
  ])
  const component = await mount(story)
  await expect(component.getByText('Latest forecast').first()).toBeVisible()
  await expect(component.getByText(/^Last updated: /)).toBeVisible()

  const refresh = component.getByRole('button', { name: 'Refresh forecasts' })
  fews.isDown = true
  await refresh.click()
  await expect(
    component.getByText(/^Refresh failed · Last updated: /),
  ).toBeVisible()
  await expect(component.getByText('Latest forecast').first()).toBeVisible()

  fews.isDown = false
  await refresh.click()
  await expect(component.getByText(/^Last updated: /)).toBeVisible()
  await expect(component.getByText('Refresh failed')).toHaveCount(0)
})
