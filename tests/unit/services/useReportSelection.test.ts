// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vite-plus/test'
import { createApp, ref, shallowRef } from 'vue'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Report } from '@deltares/fews-pi-requests'
import { useReports } from '@/services/useReports'
import { useReportSelection } from '@/services/useReportSelection'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))

const report = (moduleInstanceId: string): Report => ({
  moduleInstanceId,
  mimeType: 'text/html',
  items: ['new', 'old'].map((taskRunId) => ({
    moduleInstanceId,
    taskRunId,
    reportId: 1,
    timeZero: '2026-12-24T00:00:00Z',
    isCurrent: taskRunId === 'new',
  })),
})
const [first, second] = [report('First'), report('Second')]

async function setup(path: string, itemSelectable = true) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/reports', component: { render: () => null } }],
  })
  await router.push(path)

  const selectable = ref(itemSelectable)
  let selection!: ReturnType<typeof useReportSelection>
  const app = createApp({
    setup() {
      selection = useReportSelection(shallowRef([first, second]), {
        syncUrl: true,
        itemSelectable: () => selectable.value,
        node: () => 'basin',
      })
      return () => null
    },
  })
  app.use(router)
  app.mount(document.createElement('div'))

  return { router, selection }
}

const oldOfSecond = '/reports?report=Second&taskRunId=old&reportId=1'

describe('useReportSelection', () => {
  test('writes the run and report id of a chosen time', async () => {
    const { router, selection } = await setup('/reports?sidePanel=share')
    selection.select(second, second.items[1])

    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toEqual({
        sidePanel: 'share',
        report: 'Second',
        analysisTime: '2026-12-24T00:00:00Z',
        taskRunId: 'old',
        reportId: '1',
      }),
    )
  })

  test('without a choice of time, writes the report only and opens its current item', async () => {
    const { router, selection } = await setup(oldOfSecond, false)
    expect(selection.resolved.value).toMatchObject({ item: second.items[0] })

    selection.select(first)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toEqual({ report: 'First' }),
    )
  })

  test('shows the current item of the report that lost the linked one', async () => {
    const { router, selection } = await setup(
      '/reports?report=Second&taskRunId=gone&reportId=1',
    )
    expect(selection.resolved.value.status).toBe('missing')

    selection.showCurrent(second)
    await vi.waitFor(() =>
      expect(selection.resolved.value).toMatchObject({
        status: 'found',
        item: second.items[0],
      }),
    )
    expect(router.currentRoute.value.query).toEqual({ report: 'Second' })
  })
})

/** A report panel on a dashboard, whose node an action can change */
function setupPanel() {
  vi.spyOn(PiWebserviceProvider.prototype, 'getReports').mockResolvedValue({
    reports: [first],
  })
  const node = ref({ id: 'basin', reportIds: ['First'] })
  let selection!: ReturnType<typeof useReportSelection>
  const app = createApp({
    setup() {
      const { reports } = useReports(
        'https://example.test',
        () => node.value.reportIds,
      )
      selection = useReportSelection(reports, {
        syncUrl: false,
        itemSelectable: () => true,
        node: () => node.value.id,
      })
      return () => null
    },
  })
  app.mount(document.createElement('div'))

  return { node, selection, app }
}

describe('useReportSelection on a dashboard', () => {
  test.each([
    ['without reports', [], { status: 'empty' }],
    ['with the same reports', ['First'], { item: first.items[0] }],
  ])(
    'does not use the choice of one node for a node %s',
    async (_, reportIds, expected) => {
      const { node, selection, app } = setupPanel()
      await vi.waitFor(() =>
        expect(selection.resolved.value.status).toBe('found'),
      )
      selection.select(first, first.items[1])
      expect(selection.resolved.value).toMatchObject({ item: first.items[1] })

      node.value = { id: 'delta', reportIds }

      await vi.waitFor(() =>
        expect(selection.resolved.value).toMatchObject(expected),
      )
      app.unmount()
    },
  )

  test('what the user chose, for the full display, is of the node that is shown', async () => {
    const { node, selection, app } = setupPanel()
    await vi.waitFor(() =>
      expect(selection.resolved.value.status).toBe('found'),
    )
    // No choice: nothing to pass on
    expect(selection.chosen.value).toBeUndefined()
    selection.select(first, first.items[1])
    expect(selection.chosen.value).toMatchObject({
      report: first.moduleInstanceId,
      taskRunId: first.items[1].taskRunId,
    })

    // Another node in the panel: the choice of the node before is not its own
    node.value = { id: 'delta', reportIds: ['First'] }
    expect(selection.chosen.value).toBeUndefined()

    // Back at the node of the choice it counts again
    node.value = { id: 'basin', reportIds: ['First'] }
    expect(selection.chosen.value).toMatchObject({
      taskRunId: first.items[1].taskRunId,
    })
    app.unmount()
  })
})
