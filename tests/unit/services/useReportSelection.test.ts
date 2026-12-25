// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest'
import { createApp, ref, shallowRef } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Report } from '@deltares/fews-pi-requests'
import { useReportSelection } from '@/services/useReportSelection'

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
